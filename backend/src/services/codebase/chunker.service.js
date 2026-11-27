import crypto from 'node:crypto';

const TARGET_CHUNK_LINES = 85;
const MIN_CHUNK_LINES = 30;
const MAX_CHUNK_CHARS = 3000;
const CHUNK_OVERLAP_LINES = 12;

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Truncates excessively wide minified lines while preserving line mapping.
 */
function normalizeChunkLines(lines) {
  return lines.map((line) => {
    if (line.length <= 600) return line;
    return `${line.slice(0, 600)} ... [truncated long line]`;
  });
}

function collectOverlappingSymbols(symbols, startLine, endLine) {
  if (!Array.isArray(symbols) || symbols.length === 0) return [];
  const names = new Set();

  for (const sym of symbols) {
    if (!sym || !sym.name || !sym.line) continue;
    // Include symbols defined inside the chunk or right at the boundary above it
    if (sym.line >= Math.max(1, startLine - 5) && sym.line <= endLine) {
      names.add(String(sym.name).trim());
    }
  }

  return Array.from(names).slice(0, 24);
}

/**
 * Formats chunk text for embedding generation with structural metadata
 * (kept compact and cleanly separated from raw file content).
 */
export function buildChunkEmbeddingText({ filePath, language, startLine, endLine, symbolNames, chunkContent }) {
  const headerParts = [`File: ${filePath}`, `Language: ${language}`, `Lines: ${startLine}-${endLine}`];
  if (symbolNames.length > 0) {
    headerParts.push(`Symbols: ${symbolNames.join(', ')}`);
  }
  const combined = `${headerParts.join(' | ')}\n\n${chunkContent}`;
  return combined.slice(0, 5500);
}

/**
 * Splits a source file into overlapping, line-numbered code chunks
 * preferring natural function/class or blank-line boundaries.
 */
export function chunkSourceFile({ filePath, language, content, symbols = [] }) {
  const safeContent = typeof content === 'string' ? content.replace(/\r\n/g, '\n') : '';
  const allLines = safeContent.split('\n');
  const totalLines = allLines.length;

  if (totalLines === 0 || (totalLines === 1 && allLines[0].trim() === '')) {
    return [];
  }

  const symbolLineSet = new Set(
    (symbols || [])
      .map((s) => Number(s?.line))
      .filter((n) => Number.isFinite(n) && n >= 1)
  );

  const chunks = [];
  let cursor = 0; // 0-indexed line index
  let chunkIndex = 0;

  while (cursor < totalLines) {
    let endIdx = cursor;
    let charCount = 0;
    let bestBoundary = -1;

    while (endIdx < totalLines) {
      const lineLen = Math.min(allLines[endIdx].length, 600) + 1;
      const lineCountSoFar = endIdx - cursor + 1;

      if (lineCountSoFar > 1 && (charCount + lineLen > MAX_CHUNK_CHARS || lineCountSoFar > TARGET_CHUNK_LINES)) {
        break;
      }

      charCount += lineLen;

      if (lineCountSoFar >= MIN_CHUNK_LINES) {
        const oneBasedNextLine = endIdx + 2;
        if (symbolLineSet.has(oneBasedNextLine)) {
          bestBoundary = endIdx;
        } else if (allLines[endIdx].trim() === '' && bestBoundary === -1) {
          bestBoundary = endIdx;
        }
      }

      endIdx += 1;
    }

    // If loop broke early and we found a natural boundary, snap to it
    let chunkEndIdx = endIdx - 1;
    if (endIdx < totalLines && bestBoundary >= cursor + MIN_CHUNK_LINES - 1) {
      chunkEndIdx = bestBoundary;
    }
    if (chunkEndIdx < cursor) {
      chunkEndIdx = cursor;
    }

    const startLine = cursor + 1;
    const endLine = chunkEndIdx + 1;
    const sliceLines = normalizeChunkLines(allLines.slice(cursor, chunkEndIdx + 1));
    const chunkContent = sliceLines.join('\n').slice(0, MAX_CHUNK_CHARS + 500);
    const symbolNames = collectOverlappingSymbols(symbols, startLine, endLine);
    const contentHash = sha256(`${filePath}\n${startLine}-${endLine}\n${chunkContent}`);

    if (chunkContent.trim().length > 0) {
      chunks.push({
        filePath,
        chunkIndex,
        chunkContent,
        startLine,
        endLine,
        language,
        symbolNames,
        contentHash,
      });
      chunkIndex += 1;
    }

    if (chunkEndIdx >= totalLines - 1) {
      break;
    }

    const nextCursor = Math.max(cursor + 1, chunkEndIdx + 1 - CHUNK_OVERLAP_LINES);
    cursor = nextCursor;
  }

  return chunks;
}
