import fs from 'node:fs';
import path from 'node:path';

export function getWorkspaceRoot() {
  const configured = process.env.YINDRA_WORKSPACE_ROOT?.trim();
  if (configured && configured !== 'undefined' && configured !== 'null') {
    return path.resolve(configured);
  }

  const cwd = path.resolve(process.cwd());
  if (
    path.basename(cwd) === 'backend' &&
    fs.existsSync(path.resolve(cwd, '..', 'frontend'))
  ) {
    return path.resolve(cwd, '..');
  }
  return cwd;
}

const BLOCKED_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.test',
  'id_rsa',
  'id_ed25519',
]);

export function isSensitivePath(targetPath) {
  const base = path.basename(targetPath).toLowerCase();
  if (BLOCKED_BASENAMES.has(base)) return true;
  if (base.startsWith('.env.') && base !== '.env.example') return true;
  if (base.endsWith('.pem') || base.endsWith('.key') || base.endsWith('.p12')) return true;
  if (
    targetPath.includes(`${path.sep}.git${path.sep}config`) ||
    targetPath.includes(`${path.sep}.git${path.sep}credentials`)
  ) {
    return true;
  }
  return false;
}

export function resolveSafeWorkspacePath(relativeOrSubPath, options = {}) {
  const root = getWorkspaceRoot();
  const cleanInput = (relativeOrSubPath || '.').trim() || '.';

  if (cleanInput === '.' && !options.allowRoot) {
    throw new Error('Explicit file path is required rather than workspace root ".".');
  }

  const resolved = path.resolve(root, cleanInput);
  const relative = path.relative(root, resolved);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Access denied: path "${relativeOrSubPath}" escapes the workspace root.`);
  }

  if (isSensitivePath(resolved)) {
    throw new Error(
      `Security policy blocked access to sensitive file "${relative || cleanInput}".`
    );
  }

  return {
    absolutePath: resolved,
    relativePath: relative || '.',
  };
}

export function getScrubbedChildEnv() {
  const env = { ...process.env };
  const secretKeys = [
    'GEMINI_API_KEY',
    'GROQ_API_KEY',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'AWS_SECRET_ACCESS_KEY',
    'GITHUB_TOKEN',
    'MONGODB_URI',
    'SESSION_SECRET',
  ];
  for (const key of secretKeys) {
    delete env[key];
  }
  return env;
}

export const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.next',
  '.git',
  'dist',
  'build',
  'coverage',
  '.turbo',
]);

export function readDirectoryTreeLines(dirPath, maxDepth = 2, maxEntries = 80) {
  const root = getWorkspaceRoot();
  const lines = [];

  function walk(currentDir, depth, prefix) {
    if (depth > maxDepth || lines.length >= maxEntries) return;
    let entries;
    try {
      entries = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    for (const entry of entries) {
      if (lines.length >= maxEntries) return;
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;

      const full = path.join(currentDir, entry.name);
      if (isSensitivePath(full)) continue;

      const rel = path.relative(root, full);
      lines.push(`${prefix}${entry.isDirectory() ? `${rel}/` : rel}`);

      if (entry.isDirectory() && depth < maxDepth) {
        walk(full, depth + 1, prefix);
      }
    }
  }

  walk(dirPath, 0, '');
  return lines;
}
