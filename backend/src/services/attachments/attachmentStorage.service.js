import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { Attachment, Message } from '../../models/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ATTACHMENTS_STORAGE_ROOT = path.resolve(
  __dirname,
  '../../../storage/attachments'
);

export const MAX_ATTACHMENTS_PER_MESSAGE = 6;
export const MAX_IMAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per image
export const MAX_PDF_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per PDF
export const MAX_TEXT_FILE_BYTES = 512 * 1024; // 512 KB per code/text file
export const MAX_UPLOAD_REQUEST_BYTES = 28 * 1024 * 1024; // 28 MB batch limit
const MAX_EXTRACTED_TEXT_CHARS = 24000;
const MAX_HISTORY_IMAGES_FOR_MODEL = 6;

const IMAGE_MIME_BY_FORMAT = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
};

const TEXT_EXTENSIONS_TO_MIME = new Map([
  ['.txt', 'text/plain'],
  ['.md', 'text/markdown'],
  ['.markdown', 'text/markdown'],
  ['.csv', 'text/csv'],
  ['.tsv', 'text/tab-separated-values'],
  ['.json', 'application/json'],
  ['.xml', 'application/xml'],
  ['.yaml', 'text/yaml'],
  ['.yml', 'text/yaml'],
  ['.js', 'text/javascript'],
  ['.mjs', 'text/javascript'],
  ['.cjs', 'text/javascript'],
  ['.jsx', 'text/jsx'],
  ['.ts', 'text/typescript'],
  ['.tsx', 'text/tsx'],
  ['.py', 'text/x-python'],
  ['.java', 'text/x-java-source'],
  ['.c', 'text/x-c'],
  ['.cpp', 'text/x-c++'],
  ['.h', 'text/x-c'],
  ['.cs', 'text/x-csharp'],
  ['.go', 'text/x-go'],
  ['.rs', 'text/x-rust'],
  ['.rb', 'text/x-ruby'],
  ['.php', 'text/x-php'],
  ['.sql', 'application/sql'],
  ['.css', 'text/css'],
  ['.scss', 'text/x-scss'],
  ['.html', 'text/html'],
  ['.htm', 'text/html'],
  ['.sh', 'text/x-shellscript'],
  ['.zsh', 'text/x-shellscript'],
  ['.log', 'text/plain'],
  ['.svg', 'image/svg+xml'],
]);

function parsePngDimensions(buf) {
  if (buf.length < 24) return null;
  if (buf.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  if (!width || !height || width > 32768 || height > 32768) return null;
  return { width, height };
}

function parseJpegDimensions(buf) {
  if (buf.length < 4) return null;
  let offset = 2;
  while (offset + 4 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (marker === 0xd9 || marker === 0xda) break;
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;

    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (offset + 7 <= buf.length) {
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        if (width > 0 && height > 0) return { width, height };
      }
      break;
    }
    offset += segLen;
  }
  return null;
}

function parseWebpDimensions(buf) {
  if (buf.length < 30) return null;
  const chunkHeader = buf.subarray(12, 16).toString('ascii');
  if (chunkHeader === 'VP8X' && buf.length >= 30) {
    const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunkHeader === 'VP8 ' && buf.length >= 30) {
    const width = buf.readUInt16LE(26) & 0x3fff;
    const height = buf.readUInt16LE(28) & 0x3fff;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  if (chunkHeader === 'VP8L' && buf.length >= 25) {
    const bits = buf.readUInt32LE(21);
    const width = (bits & 0x3fff) + 1;
    const height = ((bits >> 14) & 0x3fff) + 1;
    return width > 0 && height > 0 ? { width, height } : null;
  }
  return null;
}

export function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    const dims = parsePngDimensions(buffer);
    if (!dims) return null;
    return { format: 'png', mimeType: IMAGE_MIME_BY_FORMAT.png, ...dims };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    const dims = parseJpegDimensions(buffer);
    return {
      format: 'jpeg',
      mimeType: IMAGE_MIME_BY_FORMAT.jpeg,
      width: dims?.width,
      height: dims?.height,
    };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    const dims = parseWebpDimensions(buffer);
    return {
      format: 'webp',
      mimeType: IMAGE_MIME_BY_FORMAT.webp,
      width: dims?.width,
      height: dims?.height,
    };
  }

  return null;
}

function isProbablyUtf8Text(buffer) {
  if (buffer.includes(0x00)) return false;
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  let weirdControls = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
      weirdControls += 1;
    }
  }
  return weirdControls <= sample.length * 0.05;
}

function decodePdfLiteralStrings(raw) {
  const chunks = [];
  const parenRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*(?:Tj|'|")/g;
  let match;
  while ((match = parenRegex.exec(raw)) !== null) {
    const unescaped = match[1]
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t')
      .replace(/\\\(/g, '(')
      .replace(/\\\)/g, ')')
      .replace(/\\\\/g, '\\');
    if (unescaped.trim()) chunks.push(unescaped);
  }
  return chunks.join(' ');
}

export function extractTextFromPdfBuffer(buffer) {
  try {
    const latin = buffer.toString('latin1');
    const extracted = [];
    let idx = 0;

    while (idx < latin.length && extracted.join('\n').length < MAX_EXTRACTED_TEXT_CHARS) {
      const streamStart = latin.indexOf('stream', idx);
      if (streamStart === -1) break;
      const streamEnd = latin.indexOf('endstream', streamStart);
      if (streamEnd === -1) break;

      let contentStart = streamStart + 6;
      if (latin[contentStart] === '\r' && latin[contentStart + 1] === '\n') contentStart += 2;
      else if (latin[contentStart] === '\n' || latin[contentStart] === '\r') contentStart += 1;

      const rawStreamBuf = buffer.subarray(contentStart, streamEnd);
      const headerSlice = latin.slice(Math.max(0, streamStart - 160), streamStart);
      let decoded = '';
      if (headerSlice.includes('/FlateDecode')) {
        try {
          decoded = zlib.inflateSync(rawStreamBuf).toString('latin1');
        } catch {
          decoded = '';
        }
      } else {
        decoded = rawStreamBuf.toString('latin1');
      }

      if (decoded.includes('BT') && decoded.includes('Tj')) {
        const text = decodePdfLiteralStrings(decoded).trim();
        if (text) extracted.push(text);
      }

      idx = streamEnd + 9;
    }

    const combined = extracted.join('\n').replace(/\s+\n/g, '\n').trim();
    return combined.slice(0, MAX_EXTRACTED_TEXT_CHARS);
  } catch {
    return '';
  }
}

export function sanitizeAttachmentFilename(rawName) {
  const base = path.basename(String(rawName || 'attachment')).replace(/[^\w.\- ]+/g, '_').trim();
  return base.slice(0, 200) || 'attachment';
}

export function validateAndClassifyUploadedFile(buffer, originalName, declaredMime = '') {
  const safeName = sanitizeAttachmentFilename(originalName);
  const ext = path.extname(safeName).toLowerCase();
  const normalizedDeclaredMime = String(declaredMime || '').trim().toLowerCase();

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error(`"${safeName}" is empty. Please upload a valid non-empty file.`);
  }

  // 1. Check real image binary signature (PNG, JPEG, WEBP)
  const imageSig = detectImageSignature(buffer);
  if (imageSig) {
    if (buffer.length > MAX_IMAGE_FILE_BYTES) {
      throw new Error(`Image "${safeName}" exceeds the 10 MB upload limit.`);
    }
    return {
      name: safeName,
      kind: 'image',
      mimeType: imageSig.mimeType,
      ext: imageSig.format === 'jpeg' ? '.jpg' : `.${imageSig.format}`,
      size: buffer.length,
      width: imageSig.width,
      height: imageSig.height,
    };
  }

  // Reject invalid/corrupt image payloads that claimed to be raster images (never treat as text)
  const claimsToBeImage =
    (normalizedDeclaredMime.startsWith('image/') && normalizedDeclaredMime !== 'image/svg+xml') ||
    ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.heic', '.tiff'].includes(ext);
  if (claimsToBeImage) {
    throw new Error('Please upload a valid PNG, JPG, JPEG or WEBP image.');
  }

  // 2. Check PDF magic header (%PDF-)
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    if (buffer.length > MAX_PDF_FILE_BYTES) {
      throw new Error(`PDF "${safeName}" exceeds the 10 MB upload limit.`);
    }
    return {
      name: safeName,
      kind: 'document',
      mimeType: 'application/pdf',
      ext: '.pdf',
      size: buffer.length,
    };
  }

  if (ext === '.pdf' || normalizedDeclaredMime === 'application/pdf') {
    throw new Error(`"${safeName}" is not a valid PDF file.`);
  }

  // 3. Supported text / code / markup / CSV / JSON documents
  const mappedMime = TEXT_EXTENSIONS_TO_MIME.get(ext);
  const isDeclaredText =
    normalizedDeclaredMime.startsWith('text/') ||
    normalizedDeclaredMime === 'application/json' ||
    normalizedDeclaredMime === 'application/xml';

  if (mappedMime || (isDeclaredText && ext !== '.exe' && ext !== '.bin')) {
    if (buffer.length > MAX_TEXT_FILE_BYTES) {
      throw new Error(`File "${safeName}" exceeds the 512 KB text file limit.`);
    }
    if (!isProbablyUtf8Text(buffer)) {
      throw new Error(`File "${safeName}" appears to contain binary data and cannot be read as text.`);
    }
    const kind =
      ['.txt', '.md', '.markdown', '.csv', '.tsv', '.log'].includes(ext) ? 'document' : 'code';
    return {
      name: safeName,
      kind,
      mimeType: mappedMime || 'text/plain',
      ext: ext || '.txt',
      size: buffer.length,
    };
  }

  throw new Error(
    'Please upload a valid PNG, JPG, JPEG or WEBP image, or a supported text, code, or PDF file.'
  );
}

export function resolveSafeStoragePath(storageKey) {
  const normalized = path.normalize(String(storageKey || '')).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(ATTACHMENTS_STORAGE_ROOT, normalized);
  if (!fullPath.startsWith(ATTACHMENTS_STORAGE_ROOT + path.sep)) {
    throw new Error('Invalid attachment storage path.');
  }
  return fullPath;
}

export async function saveAttachmentRecord({ userId, conversationId = null, fileBuffer, originalName, declaredMime }) {
  const validated = validateAndClassifyUploadedFile(fileBuffer, originalName, declaredMime);
  const safeUserDir = String(userId).replace(/[^a-f0-9]/gi, '');
  if (!safeUserDir) {
    throw new Error('Invalid user identity for attachment storage.');
  }

  const fileUuid = crypto.randomUUID();
  const storageKey = path.posix.join(safeUserDir, `${fileUuid}${validated.ext}`);
  const absolutePath = resolveSafeStoragePath(storageKey);

  await fs.mkdir(path.dirname(absolutePath), { recursive: true });
  await fs.writeFile(absolutePath, fileBuffer);

  const sha256 = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const created = await Attachment.create({
    userId,
    conversationId:
      conversationId && mongoose.Types.ObjectId.isValid(conversationId) ? conversationId : null,
    name: validated.name,
    kind: validated.kind,
    mimeType: validated.mimeType,
    size: validated.size,
    width: validated.width,
    height: validated.height,
    sha256,
    storageKey,
  });

  const obj = created.toObject();
  return {
    id: String(obj._id),
    name: obj.name,
    kind: obj.kind,
    mimeType: obj.mimeType,
    size: obj.size,
    ...(typeof obj.width === 'number' ? { width: obj.width } : {}),
    ...(typeof obj.height === 'number' ? { height: obj.height } : {}),
    url: `/api/attachments/${String(obj._id)}/content`,
  };
}

export async function readAttachmentBuffer(attachmentDoc) {
  const fullPath = resolveSafeStoragePath(attachmentDoc.storageKey);
  return fs.readFile(fullPath);
}

export async function deleteStoredAttachmentFiles(filter) {
  const docs = await Attachment.find(filter).select('storageKey').lean();
  await Promise.allSettled(
    docs.map((doc) => {
      try {
        return fs.unlink(resolveSafeStoragePath(doc.storageKey));
      } catch {
        return Promise.resolve();
      }
    })
  );
  await Attachment.deleteMany(filter);
}

function collectMessageAttachmentIds(msg) {
  const ids = [];
  if (Array.isArray(msg?.attachmentIds)) {
    for (const rawId of msg.attachmentIds) {
      if (typeof rawId === 'string' && mongoose.Types.ObjectId.isValid(rawId.trim())) {
        ids.push(rawId.trim());
      }
    }
  }
  if (Array.isArray(msg?.attachments)) {
    for (const att of msg.attachments) {
      const candidate = String(att?.attachmentId || att?.id || '').trim();
      if (candidate && mongoose.Types.ObjectId.isValid(candidate)) {
        ids.push(candidate);
      }
    }
  }
  return Array.from(new Set(ids));
}

/**
 * Resolves attachment references across client messages + saved DB conversation history,
 * reading verified binary/text data from backend storage without bloating MongoDB docs.
 */
export async function resolveMessagesWithAttachments({
  userId,
  conversationId = null,
  messages,
  includeImages = true,
}) {
  const allRequestedIds = new Set();
  for (const msg of messages) {
    for (const id of collectMessageAttachmentIds(msg)) {
      allRequestedIds.add(id);
    }
  }

  // If conversation exists in DB, hydrate historical user message attachment references
  // so follow-up turns preserve earlier visual/file context even if client history omitted them.
  let dbUserMessages = [];
  if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
    dbUserMessages = await Message.find({
      conversationId,
      role: 'user',
      attachments: { $exists: true, $ne: [] },
    })
      .sort({ createdAt: 1 })
      .select('content attachments createdAt')
      .lean();

    for (const dbMsg of dbUserMessages) {
      for (const att of dbMsg.attachments || []) {
        const attId = String(att.attachmentId || att.id || '').trim();
        if (mongoose.Types.ObjectId.isValid(attId)) {
          allRequestedIds.add(attId);
        }
      }
    }
  }

  const ownedAttachmentDocs = new Map();
  if (allRequestedIds.size > 0) {
    const docs = await Attachment.find({
      _id: { $in: Array.from(allRequestedIds) },
      userId,
    }).lean();

    for (const doc of docs) {
      ownedAttachmentDocs.set(String(doc._id), doc);
    }

    // Associate newly referenced attachments with this conversation
    if (conversationId && mongoose.Types.ObjectId.isValid(conversationId)) {
      const latestMsg = messages[messages.length - 1];
      const latestIds = collectMessageAttachmentIds(latestMsg).filter((id) =>
        ownedAttachmentDocs.has(id)
      );
      if (latestIds.length > 0) {
        await Attachment.updateMany(
          { _id: { $in: latestIds }, userId, conversationId: null },
          { $set: { conversationId } }
        );
      }
    }
  }

  // Match client messages back to DB attachment lists when client omitted attachmentIds on older turns
  const unmatchedDbQueue = [...dbUserMessages];
  const resolvedPerMessage = messages.map((msg) => {
    let ids = collectMessageAttachmentIds(msg).filter((id) => ownedAttachmentDocs.has(id));
    if (ids.length === 0 && msg.role === 'user' && unmatchedDbQueue.length > 0) {
      const trimmedContent = String(msg.content || '').trim();
      const idx = unmatchedDbQueue.findIndex(
        (dbm) => String(dbm.content || '').trim() === trimmedContent
      );
      if (idx !== -1) {
        const matched = unmatchedDbQueue.splice(idx, 1)[0];
        ids = (matched.attachments || [])
          .map((a) => String(a.attachmentId || a.id || '').trim())
          .filter((id) => ownedAttachmentDocs.has(id));
      }
    }
    return { msg, ids };
  });

  // Track which images belong to the latest turn vs conversation history, respecting image budget
  let remainingImageSlots = includeImages ? MAX_HISTORY_IMAGES_FOR_MODEL : 0;
  const resolvedMessages = new Array(resolvedPerMessage.length);

  for (let i = resolvedPerMessage.length - 1; i >= 0; i--) {
    const { msg, ids } = resolvedPerMessage[i];
    const resolvedImages = [];
    const resolvedDocuments = [];
    const textSections = [];
    const summaries = [];

    for (const id of ids) {
      const doc = ownedAttachmentDocs.get(id);
      if (!doc) continue;

      summaries.push({
        attachmentId: doc._id,
        id: String(doc._id),
        name: doc.name,
        kind: doc.kind,
        mimeType: doc.mimeType,
        size: doc.size,
        ...(typeof doc.width === 'number' ? { width: doc.width } : {}),
        ...(typeof doc.height === 'number' ? { height: doc.height } : {}),
        url: `/api/attachments/${String(doc._id)}/content`,
      });

      let buf;
      try {
        buf = await readAttachmentBuffer(doc);
      } catch (readErr) {
        console.warn(`[Attachment] Failed to read attachment ${id}:`, readErr?.message);
        continue;
      }

      if (doc.kind === 'image') {
        if (includeImages && remainingImageSlots > 0) {
          remainingImageSlots -= 1;
          resolvedImages.push({
            id: String(doc._id),
            name: doc.name,
            mimeType: doc.mimeType,
            base64: buf.toString('base64'),
          });
        }
      } else if (doc.mimeType === 'application/pdf') {
        const extractedText = extractTextFromPdfBuffer(buf);
        resolvedDocuments.push({
          id: String(doc._id),
          name: doc.name,
          mimeType: doc.mimeType,
          base64: buf.toString('base64'),
          extractedText,
        });
        if (extractedText) {
          textSections.push(`Attached PDF \`${doc.name}\` (extracted text):\n\`\`\`text\n${extractedText}\n\`\`\``);
        } else {
          textSections.push(`Attached PDF \`${doc.name}\` (${Math.round(doc.size / 1024)} KB).`);
        }
      } else {
        const text = buf.toString('utf8').slice(0, MAX_EXTRACTED_TEXT_CHARS);
        const ext = doc.name.includes('.') ? doc.name.split('.').pop() || 'text' : 'text';
        textSections.push(`Attached file \`${doc.name}\`:\n\`\`\`${ext}\n${text}\n\`\`\``);
      }
    }

    const baseContent = String(msg.content || '').trim();
    const augmentedContent =
      textSections.length > 0
        ? [baseContent, ...textSections].filter(Boolean).join('\n\n')
        : baseContent;

    resolvedMessages[i] = {
      role: msg.role,
      content: augmentedContent,
      rawContent: baseContent,
      attachmentSummaries: summaries,
      resolvedImages,
      resolvedDocuments,
    };
  }

  return resolvedMessages;
}
