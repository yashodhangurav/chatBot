import crypto from 'node:crypto';
import path from 'node:path';
import zlib from 'node:zlib';
import { envConfig } from '../../config/env.js';

const IGNORED_DIRECTORY_NAMES = new Set([
  'node_modules',
  '.git',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'dist',
  'build',
  'out',
  'coverage',
  'vendor',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
  '.venv',
  'venv',
  '.idea',
  '.vscode',
  'target',
  '.gradle',
  '.turbo',
  '.cache',
  'tmp',
]);

const IGNORED_FILE_BASENAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'package-lock.json',
  'yarn.lock',
  'pnpm-lock.yaml',
  'bun.lock',
  'bun.lockb',
  'uv.lock',
  'cargo.lock',
  'poetry.lock',
  'composer.lock',
  'gemfile.lock',
  'pipfile.lock',
  '.npmrc',
  '.pypirc',
  '.netrc',
  'id_rsa',
  'id_ed25519',
]);

const BINARY_OR_NON_SOURCE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.ico',
  '.tiff',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.eot',
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.bz2',
  '.7z',
  '.rar',
  '.pdf',
  '.exe',
  '.dll',
  '.so',
  '.dylib',
  '.bin',
  '.class',
  '.jar',
  '.war',
  '.pyc',
  '.pyo',
  '.o',
  '.a',
  '.mp3',
  '.mp4',
  '.mov',
  '.avi',
  '.wav',
  '.webm',
  '.sqlite',
  '.db',
  '.pem',
  '.key',
  '.p12',
  '.pfx',
]);

const SUPPORTED_SOURCE_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.jsx',
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.py',
  '.java',
  '.c',
  '.cc',
  '.cpp',
  '.cxx',
  '.h',
  '.hpp',
  '.cs',
  '.go',
  '.rs',
  '.rb',
  '.php',
  '.swift',
  '.kt',
  '.kts',
  '.scala',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.sass',
  '.less',
  '.json',
  '.jsonc',
  '.md',
  '.mdx',
  '.markdown',
  '.txt',
  '.sql',
  '.prisma',
  '.graphql',
  '.gql',
  '.yaml',
  '.yml',
  '.toml',
  '.xml',
  '.ini',
  '.cfg',
  '.conf',
  '.sh',
  '.bash',
  '.zsh',
  '.ps1',
  '.vue',
  '.svelte',
  '.astro',
  '.svg',
]);

const SUPPORTED_SPECIAL_BASENAMES = new Set([
  'dockerfile',
  'makefile',
  '.gitignore',
  '.dockerignore',
  '.eslintrc',
  '.prettierrc',
  '.env.example',
  '.env.sample',
  'readme',
  'license',
  'procfile',
  'tsconfig.json',
  'package.json',
]);

export function shouldIgnoreRelativePath(relPath) {
  const parts = relPath.split('/').filter(Boolean);
  if (parts.length === 0) return true;

  for (let i = 0; i < parts.length - 1; i++) {
    if (IGNORED_DIRECTORY_NAMES.has(parts[i])) {
      return true;
    }
  }

  const baseName = parts[parts.length - 1];
  const lowerBase = baseName.toLowerCase();

  if (IGNORED_FILE_BASENAMES.has(lowerBase)) return true;

  // Exclude secret .env files & credential files while allowing templates like .env.example
  if (
    ((lowerBase === '.env' || lowerBase.startsWith('.env.')) &&
      !lowerBase.endsWith('.example') &&
      !lowerBase.endsWith('.sample')) ||
    /^secrets?\.(json|ya?ml|toml|env)$/i.test(lowerBase) ||
    /^credentials?(\.[a-z]+)?\.json$/i.test(lowerBase)
  ) {
    return true;
  }

  if (lowerBase.endsWith('.min.js') || lowerBase.endsWith('.min.css') || lowerBase.endsWith('.map')) {
    return true;
  }

  const ext = path.posix.extname(lowerBase);
  if (BINARY_OR_NON_SOURCE_EXTENSIONS.has(ext)) return true;

  if (SUPPORTED_SOURCE_EXTENSIONS.has(ext)) return false;
  if (SUPPORTED_SPECIAL_BASENAMES.has(lowerBase)) return false;

  return true;
}

export function sanitizeZipEntryPath(rawEntryName) {
  const unified = String(rawEntryName || '').replace(/\\/g, '/');
  if (!unified || unified.includes('\0')) return null;
  if (/^[a-zA-Z]:/.test(unified) || unified.startsWith('/')) return null;

  const normalized = path.posix.normalize(unified).replace(/^\.\//, '');
  if (!normalized || normalized === '.' || normalized === '..' || normalized.startsWith('../')) {
    return null;
  }
  if (normalized.split('/').some((seg) => seg === '..')) {
    return null;
  }
  return normalized;
}

function isProbablySourceText(buffer) {
  if (!Buffer.isBuffer(buffer)) return false;
  if (buffer.includes(0x00)) return false;
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  let suspicious = 0;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i];
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) {
      suspicious += 1;
    }
  }
  return suspicious <= sample.length * 0.05;
}

function findEndOfCentralDirectoryOffset(buf) {
  const minOffset = Math.max(0, buf.length - 65557);
  for (let pos = buf.length - 22; pos >= minOffset; pos--) {
    if (
      buf[pos] === 0x50 &&
      buf[pos + 1] === 0x4b &&
      buf[pos + 2] === 0x05 &&
      buf[pos + 3] === 0x06
    ) {
      const commentLen = buf.readUInt16LE(pos + 20);
      if (pos + 22 + commentLen <= buf.length) {
        return pos;
      }
    }
  }
  return -1;
}

function inflateRawWithHardLimit(compressedBuf, maxOutputLength) {
  return new Promise((resolve, reject) => {
    const inflater = zlib.createInflateRaw({ maxOutputLength });
    const chunks = [];
    let total = 0;
    let settled = false;

    inflater.on('data', (chunk) => {
      if (settled) return;
      total += chunk.length;
      if (total > maxOutputLength) {
        settled = true;
        inflater.destroy();
        reject(new Error('ZIP_ENTRY_LIMIT_EXCEEDED'));
        return;
      }
      chunks.push(chunk);
    });

    inflater.on('end', () => {
      if (!settled) {
        settled = true;
        resolve(Buffer.concat(chunks));
      }
    });

    inflater.on('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });

    inflater.end(compressedBuf);
  });
}

function stripSharedTopRoot(entries) {
  if (entries.length === 0) return entries;
  const firstSlashSet = new Set();
  for (const item of entries) {
    const idx = item.filePath.indexOf('/');
    if (idx <= 0) {
      return entries;
    }
    firstSlashSet.add(item.filePath.slice(0, idx));
    if (firstSlashSet.size > 1) {
      return entries;
    }
  }
  const sharedRoot = Array.from(firstSlashSet)[0];
  if (!sharedRoot) return entries;

  const prefix = `${sharedRoot}/`;
  return entries.map((item) => ({
    ...item,
    filePath: item.filePath.slice(prefix.length),
  }));
}

export async function extractSafeZipSourceFiles(zipBuffer) {
  if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
    throw new Error('Uploaded file is not a valid ZIP archive.');
  }

  const maxZipBytes = envConfig.codebaseMaxZipBytes;
  const maxExtractedBytes = envConfig.codebaseMaxExtractedBytes;
  const maxFileBytes = envConfig.codebaseMaxFileBytes;
  const maxFiles = envConfig.codebaseMaxFiles;

  if (zipBuffer.length > maxZipBytes) {
    throw new Error(
      `ZIP archive exceeds maximum upload limit of ${Math.round(maxZipBytes / (1024 * 1024))} MB.`
    );
  }

  const eocdOffset = findEndOfCentralDirectoryOffset(zipBuffer);
  if (eocdOffset === -1) {
    throw new Error('Invalid or corrupted ZIP archive (missing central directory).');
  }

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = zipBuffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = zipBuffer.readUInt32LE(eocdOffset + 16);

  if (
    totalEntries === 0xffff ||
    centralDirOffset === 0xffffffff ||
    centralDirOffset + centralDirSize > eocdOffset
  ) {
    throw new Error('Unsupported ZIP format or ZIP64 archive exceeds permitted limits.');
  }

  if (totalEntries > 15000) {
    throw new Error('ZIP archive contains too many entries to safely inspect.');
  }

  let cursor = centralDirOffset;
  const rawEligible = [];
  let totalDecompressedBudget = 0;

  for (let i = 0; i < totalEntries; i++) {
    if (cursor + 46 > eocdOffset) {
      throw new Error('Corrupted ZIP central directory header.');
    }
    const sig = zipBuffer.readUInt32LE(cursor);
    if (sig !== 0x02014b50) {
      throw new Error('Corrupted ZIP central directory entry signature.');
    }

    const flags = zipBuffer.readUInt16LE(cursor + 8);
    const method = zipBuffer.readUInt16LE(cursor + 10);
    const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
    const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
    const fileNameLen = zipBuffer.readUInt16LE(cursor + 28);
    const extraLen = zipBuffer.readUInt16LE(cursor + 30);
    const commentLen = zipBuffer.readUInt16LE(cursor + 32);
    const externalAttrs = zipBuffer.readUInt32LE(cursor + 38);
    const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);

    const nextCursor = cursor + 46 + fileNameLen + extraLen + commentLen;
    if (nextCursor > eocdOffset) {
      throw new Error('Truncated ZIP filename header.');
    }

    const nameSlice = zipBuffer.subarray(cursor + 46, cursor + 46 + fileNameLen);
    const rawName = (flags & 0x0800 ? nameSlice.toString('utf8') : nameSlice.toString('latin1')).trim();
    cursor = nextCursor;

    if (!rawName || rawName.endsWith('/')) {
      continue;
    }

    // Reject Unix symlinks cleanly
    const unixMode = (externalAttrs >>> 16) & 0o170000;
    if (unixMode === 0o120000) {
      continue;
    }

    const safePath = sanitizeZipEntryPath(rawName);
    if (!safePath) {
      throw new Error(`Unsafe file path detected in ZIP archive: "${rawName.slice(0, 80)}"`);
    }

    if (shouldIgnoreRelativePath(safePath)) {
      continue;
    }

    if (rawEligible.length >= maxFiles) {
      throw new Error(`Project exceeds maximum indexable file count (${maxFiles} files).`);
    }

    if (uncompressedSize > maxFileBytes) {
      continue;
    }

    if (compressedSize > 0 && uncompressedSize / compressedSize > 120 && uncompressedSize > 100 * 1024) {
      throw new Error('Potential ZIP bomb detected (excessive compression ratio).');
    }

    if (totalDecompressedBudget + uncompressedSize > maxExtractedBytes) {
      throw new Error(
        `Extracted project exceeds maximum allowed source size (${Math.round(maxExtractedBytes / (1024 * 1024))} MB).`
      );
    }

    if (localHeaderOffset + 30 > centralDirOffset) {
      throw new Error('Corrupted ZIP local file offset.');
    }
    if (zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error('Invalid local file header signature in ZIP.');
    }

    const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralDirOffset) {
      throw new Error('Corrupted ZIP entry data bounds.');
    }

    const compressedSlice = zipBuffer.subarray(dataStart, dataEnd);
    let contentBuf;

    if (method === 0) {
      if (compressedSlice.length > maxFileBytes) continue;
      contentBuf = compressedSlice;
    } else if (method === 8) {
      try {
        contentBuf = await inflateRawWithHardLimit(compressedSlice, maxFileBytes);
      } catch (infErr) {
        if (infErr instanceof Error && infErr.message === 'ZIP_ENTRY_LIMIT_EXCEEDED') {
          throw new Error('Potential ZIP bomb detected while decompressing file.');
        }
        continue;
      }
    } else {
      continue;
    }

    if (
      compressedSlice.length > 0 &&
      contentBuf.length / compressedSlice.length > 120 &&
      contentBuf.length > 100 * 1024
    ) {
      throw new Error('Potential ZIP bomb detected after decompression.');
    }

    totalDecompressedBudget += contentBuf.length;
    if (totalDecompressedBudget > maxExtractedBytes) {
      throw new Error(
        `Extracted project exceeds maximum allowed source size (${Math.round(maxExtractedBytes / (1024 * 1024))} MB).`
      );
    }

    if (!isProbablySourceText(contentBuf)) {
      continue;
    }

    const content = contentBuf.toString('utf8');
    const contentHash = crypto.createHash('sha256').update(contentBuf).digest('hex');

    rawEligible.push({
      filePath: safePath,
      sizeBytes: contentBuf.length,
      content,
      contentHash,
    });
  }

  const normalizedFiles = stripSharedTopRoot(rawEligible).filter((f) => Boolean(f.filePath));
  if (normalizedFiles.length === 0) {
    throw new Error('No supported source code files were found in the uploaded ZIP archive.');
  }

  return normalizedFiles;
}

export function parsePublicGithubUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error('Invalid GitHub repository URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only HTTP/HTTPS GitHub URLs are allowed.');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new Error('Only public github.com repository URLs are supported.');
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new Error('Please specify a valid GitHub repository URL (e.g. https://github.com/owner/repo).');
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (!/^[a-zA-Z0-9_.-]+$/.test(owner) || !/^[a-zA-Z0-9_.-]+$/.test(repo)) {
    throw new Error('Invalid GitHub owner or repository name.');
  }

  let branchFromUrl = null;
  if (segments[2] === 'tree' && segments[3]) {
    branchFromUrl = segments.slice(3).join('/');
  }

  return {
    owner,
    repo,
    branchFromUrl,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

export async function fetchPublicGithubArchive({ repositoryUrl, branch = '' }) {
  const { owner, repo, branchFromUrl, canonicalUrl } = parsePublicGithubUrl(repositoryUrl);
  const targetBranch = (branch || branchFromUrl || '').trim();
  const refPath = targetBranch ? `/${encodeURIComponent(targetBranch)}` : '';
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/zipball${refPath}`;

  const reqHeaders = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'YINDRA-Codebase-Intelligence/1.0',
  };
  const publicToken = process.env.GITHUB_PUBLIC_API_TOKEN?.trim();
  if (publicToken) {
    reqHeaders.Authorization = `Bearer ${publicToken}`;
  }

  let response;
  try {
    response = await fetch(apiUrl, {
      method: 'GET',
      headers: reqHeaders,
      signal: AbortSignal.timeout(35000),
      redirect: 'follow',
    });
  } catch (err) {
    throw new Error(
      `Unable to reach GitHub to download ${owner}/${repo}: ${err instanceof Error ? err.message : 'Network error'}`
    );
  }

  if (response.status === 404) {
    throw new Error(
      `Public repository "${owner}/${repo}"${targetBranch ? ` (branch "${targetBranch}")` : ''} was not found. Private repositories are not supported.`
    );
  }
  if (response.status === 403 || response.status === 429) {
    throw new Error(
      'GitHub API rate limit exceeded. Configure GITHUB_PUBLIC_API_TOKEN on the server or upload a ZIP archive directly.'
    );
  }
  if (!response.ok) {
    throw new Error(`GitHub download failed with status ${response.status}.`);
  }

  const maxZipBytes = envConfig.codebaseMaxZipBytes;
  const contentLength = Number(response.headers.get('content-length') || '0');
  if (Number.isFinite(contentLength) && contentLength > maxZipBytes) {
    throw new Error(
      `Repository ZIP exceeds maximum allowed size (${Math.round(maxZipBytes / (1024 * 1024))} MB).`
    );
  }

  if (!response.body) {
    throw new Error('GitHub returned an empty archive stream.');
  }

  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.length;
    if (received > maxZipBytes) {
      await reader.cancel().catch(() => {});
      throw new Error(
        `Repository ZIP exceeds maximum allowed size (${Math.round(maxZipBytes / (1024 * 1024))} MB).`
      );
    }
    chunks.push(value);
  }

  const zipBuffer = Buffer.concat(chunks);
  return {
    zipBuffer,
    repoName: repo,
    canonicalUrl,
    resolvedBranch: targetBranch || 'default',
  };
}
