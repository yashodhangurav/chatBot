import mongoose from 'mongoose';
import { connectDB } from '../config/database.js';
import { Attachment, Conversation } from '../models/index.js';
import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  MAX_UPLOAD_REQUEST_BYTES,
  readAttachmentBuffer,
  saveAttachmentRecord,
} from '../services/attachments/attachmentStorage.service.js';
import { isConversationUnlocked } from '../utils/tokens.js';

function readRawRequestBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;

    req.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxBytes) {
        settled = true;
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks));
      }
    });

    req.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

export async function uploadAttachments(req, res, next) {
  try {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return res.status(400).json({
        error: 'Expected multipart/form-data upload.',
      });
    }

    let rawBuffer;
    try {
      rawBuffer = await readRawRequestBody(req, MAX_UPLOAD_REQUEST_BYTES);
    } catch (readErr) {
      if (readErr instanceof Error && readErr.message === 'PAYLOAD_TOO_LARGE') {
        return res.status(413).json({
          error: 'Upload exceeds the maximum total size of 28 MB.',
        });
      }
      throw readErr;
    }

    if (!rawBuffer || rawBuffer.length === 0) {
      return res.status(400).json({ error: 'Upload body cannot be empty.' });
    }

    let formData;
    try {
      formData = await new Response(rawBuffer, {
        headers: { 'content-type': contentType },
      }).formData();
    } catch {
      return res.status(400).json({
        error: 'Unable to parse uploaded multipart form data.',
      });
    }

    const conversationIdRaw = formData.get('conversationId');
    const conversationId =
      typeof conversationIdRaw === 'string' && conversationIdRaw.trim()
        ? conversationIdRaw.trim()
        : null;

    await connectDB();

    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({ error: 'Invalid conversation ID.' });
      }
      const conv = await Conversation.findById(conversationId).lean();
      if (!conv) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      if (String(conv.userId) !== req.auth.user.id && req.auth.user.role !== 'admin') {
        return res.status(403).json({ error: 'You do not have permission to attach files here.' });
      }
      if (!isConversationUnlocked(req, conv)) {
        return res.status(423).json({
          error: 'Conversation is locked. Unlock it before uploading files.',
          code: 'CONVERSATION_LOCKED',
          locked: true,
        });
      }
    }

    const uploadedFiles = [];
    for (const [, value] of formData.entries()) {
      if (value && typeof value === 'object' && typeof value.arrayBuffer === 'function') {
        uploadedFiles.push(value);
      }
    }

    if (uploadedFiles.length === 0) {
      return res.status(400).json({
        error: 'No files attached. Please select at least one valid image or supported file.',
      });
    }

    if (uploadedFiles.length > MAX_ATTACHMENTS_PER_MESSAGE) {
      return res.status(400).json({
        error: `You can attach up to ${MAX_ATTACHMENTS_PER_MESSAGE} files per message.`,
      });
    }

    const saved = [];
    for (const file of uploadedFiles) {
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      try {
        const record = await saveAttachmentRecord({
          userId: req.auth.user.id,
          conversationId,
          fileBuffer: buffer,
          originalName: file.name || 'upload',
          declaredMime: file.type || '',
        });
        saved.push(record);
      } catch (valErr) {
        const msg =
          valErr instanceof Error
            ? valErr.message
            : 'Unable to process this image. Please upload it again.';
        return res.status(400).json({ error: msg });
      }
    }

    return res.status(201).json({ attachments: saved });
  } catch (err) {
    console.warn('[Attachments Upload Error]', err instanceof Error ? err.message : err);
    return next(err);
  }
}

export async function getAttachmentContent(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: 'Invalid attachment ID.' });
    }

    await connectDB();
    const attachment = await Attachment.findById(id).lean();
    if (!attachment) {
      return res.status(404).json({ error: 'Attachment not found.' });
    }

    if (
      String(attachment.userId) !== req.auth.user.id &&
      req.auth.user.role !== 'admin'
    ) {
      return res.status(403).json({ error: 'Forbidden: attachment access denied.' });
    }

    if (attachment.conversationId) {
      const conv = await Conversation.findById(attachment.conversationId).lean();
      if (conv && !isConversationUnlocked(req, conv)) {
        return res.status(423).json({
          error: 'Conversation is locked. Unlock to view attachments.',
          code: 'CONVERSATION_LOCKED',
          locked: true,
        });
      }
    }

    const buffer = await readAttachmentBuffer(attachment).catch(() => null);
    if (!buffer) {
      return res.status(404).json({ error: 'Attachment file is missing from storage.' });
    }

    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${attachment.name.replace(/"/g, '')}"`
    );
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}
