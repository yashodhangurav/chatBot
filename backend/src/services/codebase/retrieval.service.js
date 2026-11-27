import path from 'node:path';
import mongoose from 'mongoose';
import { envConfig } from '../../config/env.js';
import { CodebaseChunk, CodebaseFile } from '../../models/index.js';
import { cosineSimilarity, generateQueryEmbedding } from './embedding.service.js';

const MAX_CACHED_PROJECTS = 4;
const projectVectorCache = new Map();

export function invalidateProjectRetrievalCache(projectId) {
  if (!projectId) return;
  const prefix = `${String(projectId)}:`;
  for (const key of Array.from(projectVectorCache.keys())) {
    if (key.startsWith(prefix)) {
      projectVectorCache.delete(key);
    }
  }
}

export function getAtlasVectorSetupGuide(indexName = envConfig.atlasVectorIndexName) {
  return {
    collection: 'codebasechunks',
    indexName,
    definition: {
      fields: [
        {
          type: 'vector',
          path: 'embedding',
          numDimensions: 768,
          similarity: 'cosine',
        },
        { type: 'filter', path: 'projectId' },
        { type: 'filter', path: 'userId' },
      ],
    },
  };
}

async function loadProjectChunksCached(project) {
  const cacheKey = `${String(project._id)}:${project.lastIndexedAt || ''}:${project.totalChunks || 0}`;
  if (projectVectorCache.has(cacheKey)) {
    const hit = projectVectorCache.get(cacheKey);
    // Refresh LRU order
    projectVectorCache.delete(cacheKey);
    projectVectorCache.set(cacheKey, hit);
    return hit;
  }

  invalidateProjectRetrievalCache(project._id);

  const chunks = await CodebaseChunk.find({
    projectId: project._id,
    userId: project.userId,
  })
    .select('filePath chunkIndex chunkContent startLine endLine language symbolNames embedding')
    .lean();

  if (projectVectorCache.size >= MAX_CACHED_PROJECTS) {
    const oldestKey = projectVectorCache.keys().next().value;
    if (oldestKey) projectVectorCache.delete(oldestKey);
  }
  projectVectorCache.set(cacheKey, chunks);
  return chunks;
}

const STOP_WORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'on', 'to', 'for', 'with', 'and', 'or', 'a', 'an',
  'this', 'that', 'these', 'those', 'what', 'which', 'where', 'when', 'why', 'how',
  'does', 'do', 'did', 'can', 'could', 'would', 'should', 'please', 'tell', 'me',
  'explain', 'show', 'find', 'about', 'into', 'from', 'using', 'use', 'code', 'project',
  'file', 'files', 'function', 'class', 'are', 'be', 'it', 'its', 'if', 'we', 'you',
]);

export function detectCodebaseTaskMode(queryText) {
  const q = String(queryText || '').toLowerCase();

  if (/\b(depend|depends|dependency|dependencies|impact|affect|breaks?|caller|callers|imported by|imports?)\b/.test(q)) {
    return 'dependency_impact';
  }
  if (/\b(bug|error|issue|fail|failing|crash|broken|exception|vulnerability|security|leak|race|wrong|fix)\b/.test(q)) {
    return 'bug_investigation';
  }
  if (/\b(readme|document|documentation|docs|onboarding|api spec|swagger|summarize)\b/.test(q)) {
    return 'documentation';
  }
  if (/\b(architecture|overview|folder structure|tech stack|how is .* structured|explain this project|whole project)\b/.test(q)) {
    return 'project_explanation';
  }
  if (/\b(explain|walk through|what does|how does|purpose of)\b/.test(q)) {
    return 'code_explanation';
  }

  return 'general_search';
}

function tokenizeQuery(queryText) {
  const expanded = String(queryText || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[/_.:\\()[\]{}<>,;'"`!?=-]+/g, ' ')
    .toLowerCase();

  const rawTokens = expanded
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  return Array.from(new Set(rawTokens)).slice(0, 32);
}

/**
 * Resolves relative JS/TS/Python import paths against stored project file paths.
 */
function resolveImportToFilePath(fromFilePath, importSpecifier, allFilePathsSet) {
  const cleanSpec = String(importSpecifier || '').trim();
  if (!cleanSpec || !cleanSpec.startsWith('.')) {
    return null;
  }

  const fromDir = path.posix.dirname(fromFilePath);
  const normalizedBase = path.posix.normalize(path.posix.join(fromDir, cleanSpec));

  const candidates = [
    normalizedBase,
    `${normalizedBase}.ts`,
    `${normalizedBase}.tsx`,
    `${normalizedBase}.js`,
    `${normalizedBase}.jsx`,
    `${normalizedBase}.mjs`,
    `${normalizedBase}.cjs`,
    `${normalizedBase}.py`,
    `${normalizedBase}/index.ts`,
    `${normalizedBase}/index.tsx`,
    `${normalizedBase}/index.js`,
    `${normalizedBase}/index.jsx`,
  ];

  // Also handle ESM `.js` imports pointing to `.ts`/`.tsx` source files
  if (normalizedBase.endsWith('.js')) {
    const stem = normalizedBase.slice(0, -3);
    candidates.push(`${stem}.ts`, `${stem}.tsx`, `${stem}.jsx`);
  }

  for (const candidate of candidates) {
    if (allFilePathsSet.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Builds a deterministic bidirectional file dependency map across stored project files.
 */
export function buildDependencyGraph(fileDocs) {
  const allPaths = new Set(fileDocs.map((f) => f.filePath));
  const importsByFile = new Map();
  const dependentsByFile = new Map();

  for (const f of fileDocs) {
    importsByFile.set(f.filePath, []);
    dependentsByFile.set(f.filePath, []);
  }

  for (const f of fileDocs) {
    const resolvedTargets = new Set();
    for (const imp of f.imports || []) {
      const target = resolveImportToFilePath(f.filePath, imp, allPaths);
      if (target && target !== f.filePath) {
        resolvedTargets.add(target);
      } else if (!imp.startsWith('.')) {
        // Also try matching suffix-based aliases like `@/components/...`
        const aliasClean = imp.replace(/^[@~]\//, '');
        for (const p of allPaths) {
          if (
            p === aliasClean ||
            p.endsWith(`/${aliasClean}`) ||
            p.endsWith(`/${aliasClean}.ts`) ||
            p.endsWith(`/${aliasClean}.tsx`) ||
            p.endsWith(`/${aliasClean}.js`) ||
            p.endsWith(`/${aliasClean}.jsx`)
          ) {
            resolvedTargets.add(p);
            break;
          }
        }
      }
    }

    const targetsList = Array.from(resolvedTargets);
    importsByFile.set(f.filePath, targetsList);
    for (const target of targetsList) {
      const rev = dependentsByFile.get(target) || [];
      rev.push(f.filePath);
      dependentsByFile.set(target, rev);
    }
  }

  return { importsByFile, dependentsByFile };
}

function scoreLexicalChunk(chunk, tokens, rawQueryLower, selectedFilePath, graphNeighborSet) {
  const pathLower = chunk.filePath.toLowerCase();
  const contentLower = chunk.chunkContent.toLowerCase();
  const symbolsLower = (chunk.symbolNames || []).map((s) => s.toLowerCase());

  let hits = 0;
  let weighted = 0;

  if (pathLower && rawQueryLower.includes(pathLower)) {
    weighted += 0.65;
  }
  const baseName = path.posix.basename(pathLower);
  if (baseName.length > 3 && rawQueryLower.includes(baseName)) {
    weighted += 0.45;
  }

  for (const tok of tokens) {
    let matchedHere = false;
    if (pathLower.includes(tok)) {
      weighted += 0.14;
      matchedHere = true;
    }
    if (symbolsLower.some((s) => s.includes(tok))) {
      weighted += 0.22;
      matchedHere = true;
    }
    if (contentLower.includes(tok)) {
      weighted += 0.10;
      matchedHere = true;
    }
    if (matchedHere) hits += 1;
  }

  const coverage = tokens.length > 0 ? hits / tokens.length : 0;
  let bonus = 0;

  if (selectedFilePath && chunk.filePath === selectedFilePath) {
    bonus += /\b(this file|current file|selected|here)\b/.test(rawQueryLower) ? 0.45 : 0.18;
  }
  if (graphNeighborSet.has(chunk.filePath)) {
    bonus += 0.2;
  }

  return Math.min(1, coverage * 0.45 + Math.min(0.6, weighted) + bonus);
}

async function tryAtlasVectorSearch({ projectId, userId, queryEmbedding, limit = 24 }) {
  try {
    const pipeline = [
      {
        $vectorSearch: {
          index: envConfig.atlasVectorIndexName,
          path: 'embedding',
          queryVector: queryEmbedding,
          numCandidates: Math.max(limit * 4, 80),
          limit,
          filter: {
            projectId: new mongoose.Types.ObjectId(projectId),
            userId: new mongoose.Types.ObjectId(userId),
          },
        },
      },
      {
        $project: {
          filePath: 1,
          chunkIndex: 1,
          chunkContent: 1,
          startLine: 1,
          endLine: 1,
          language: 1,
          symbolNames: 1,
          vectorScore: { $meta: 'vectorSearchScore' },
        },
      },
    ];

    const docs = await CodebaseChunk.aggregate(pipeline);
    if (!Array.isArray(docs) || docs.length === 0) {
      return { ok: false, docs: [], note: 'Atlas $vectorSearch returned 0 candidates' };
    }
    return { ok: true, docs, note: null };
  } catch (err) {
    return {
      ok: false,
      docs: [],
      note: `Atlas $vectorSearch unavailable (${err instanceof Error ? err.message : 'index not configured'}); using local cosine similarity`,
    };
  }
}

/**
 * Retrieves grounded code chunks, file dependency links, and structural context for a project question.
 */
export async function retrieveCodebaseContext({
  project,
  query,
  selectedFilePath = null,
  limit = 10,
}) {
  const projectId = project._id;
  const userId = project.userId;
  const taskMode = detectCodebaseTaskMode(query);
  const rawQueryLower = String(query || '').toLowerCase();
  const tokens = tokenizeQuery(query);

  // Stage 1: Load lightweight file metadata + dependency graph
  const fileDocs = await CodebaseFile.find({ projectId, userId })
    .select('filePath directory language lineCount imports symbols')
    .sort({ filePath: 1 })
    .lean();

  const { importsByFile, dependentsByFile } = buildDependencyGraph(fileDocs);

  // Identify explicitly referenced or top-matching files for dependency expansion
  const focusedFiles = new Set();
  if (selectedFilePath && fileDocs.some((f) => f.filePath === selectedFilePath)) {
    focusedFiles.add(selectedFilePath);
  }
  for (const f of fileDocs) {
    const pLower = f.filePath.toLowerCase();
    const bLower = path.posix.basename(pLower);
    if (rawQueryLower.includes(pLower) || (bLower.length >= 4 && rawQueryLower.includes(bLower))) {
      focusedFiles.add(f.filePath);
    }
  }

  const graphNeighborSet = new Set();
  for (const fp of focusedFiles) {
    for (const dep of importsByFile.get(fp) || []) graphNeighborSet.add(dep);
    for (const parent of dependentsByFile.get(fp) || []) graphNeighborSet.add(parent);
  }

  // Stage 2: Generate query embedding when embeddings exist on project
  let queryEmbedding = null;
  let searchMethodUsed = 'lexical_and_symbol';
  let searchNote = null;

  const hasEmbeddedChunks =
    project.vectorSearchMode === 'atlas_vector' || project.vectorSearchMode === 'cosine_local';

  if (hasEmbeddedChunks) {
    const qEmbed = await generateQueryEmbedding(query);
    if (qEmbed.available && qEmbed.embedding) {
      queryEmbedding = qEmbed.embedding;
    } else if (qEmbed.error) {
      searchNote = `Query embedding unavailable (${qEmbed.error}); used lexical & symbol retrieval.`;
    }
  }

  let candidateScores = [];

  // Stage 3A: Try MongoDB Atlas Vector Search if explicitly enabled
  if (queryEmbedding && envConfig.atlasVectorSearchEnabled) {
    const atlasRes = await tryAtlasVectorSearch({
      projectId,
      userId,
      queryEmbedding,
      limit: 28,
    });
    if (atlasRes.ok) {
      searchMethodUsed = 'atlas_vector_hybrid';
      candidateScores = atlasRes.docs.map((doc) => {
        const lex = scoreLexicalChunk(doc, tokens, rawQueryLower, selectedFilePath, graphNeighborSet);
        const vec = Math.max(0, Math.min(1, Number(doc.vectorScore || 0)));
        return {
          ...doc,
          vectorScore: vec,
          lexicalScore: lex,
          combinedScore: vec * 0.65 + lex * 0.35,
        };
      });
    } else if (atlasRes.note) {
      searchNote = atlasRes.note;
    }
  }

  // Stage 3B: Local Cosine + Hybrid Lexical/Symbol Search (primary local mode or Atlas fallback)
  if (candidateScores.length === 0) {
    const allChunks = await loadProjectChunksCached(project);

    let usedVectors = false;
    candidateScores = allChunks.map((doc) => {
      const lex = scoreLexicalChunk(doc, tokens, rawQueryLower, selectedFilePath, graphNeighborSet);
      let vec = 0;
      if (queryEmbedding && Array.isArray(doc.embedding) && doc.embedding.length === queryEmbedding.length) {
        vec = Math.max(0, cosineSimilarity(queryEmbedding, doc.embedding));
        usedVectors = true;
      }

      const combinedScore = usedVectors && queryEmbedding ? vec * 0.62 + lex * 0.38 : lex;
      return {
        filePath: doc.filePath,
        chunkIndex: doc.chunkIndex,
        chunkContent: doc.chunkContent,
        startLine: doc.startLine,
        endLine: doc.endLine,
        language: doc.language,
        symbolNames: doc.symbolNames || [],
        vectorScore: vec,
        lexicalScore: lex,
        combinedScore,
      };
    });

    if (usedVectors) {
      searchMethodUsed = 'cosine_local_hybrid';
    }
  }

  // Sort & diversify across files (max 3 chunks per file unless file is explicitly selected)
  candidateScores.sort((a, b) => b.combinedScore - a.combinedScore);

  const selectedChunks = [];
  const countPerFile = new Map();

  for (const cand of candidateScores) {
    if (selectedChunks.length >= limit) break;
    const perFileCap = selectedFilePath && cand.filePath === selectedFilePath ? 4 : 3;
    const seenForFile = countPerFile.get(cand.filePath) || 0;
    if (seenForFile >= perFileCap) continue;

    // Exclude zero-signal noise if we already have at least 4 relevant chunks
    if (selectedChunks.length >= 4 && cand.combinedScore <= 0.01) break;

    selectedChunks.push(cand);
    countPerFile.set(cand.filePath, seenForFile + 1);
  }

  // If overview / documentation mode needs entry points & manifest visibility, ensure entry/config snippet presence
  if ((taskMode === 'project_explanation' || taskMode === 'documentation') && selectedChunks.length < limit) {
    const alreadyFiles = new Set(selectedChunks.map((c) => c.filePath));
    const priorityPaths = [...(project.entryPoints || []), ...(project.configFiles || [])];
    for (const pPath of priorityPaths) {
      if (selectedChunks.length >= limit) break;
      if (alreadyFiles.has(pPath)) continue;
      const firstChunk = candidateScores.find((c) => c.filePath === pPath && c.chunkIndex === 0);
      if (firstChunk) {
        selectedChunks.push(firstChunk);
        alreadyFiles.add(pPath);
      }
    }
  }

  // Build concise dependency lines relevant to retrieved/focused files
  const relevantFilesForGraph = new Set([
    ...focusedFiles,
    ...selectedChunks.slice(0, 5).map((c) => c.filePath),
  ]);

  const dependencyRelations = [];
  for (const fp of relevantFilesForGraph) {
    const imports = importsByFile.get(fp) || [];
    const dependents = dependentsByFile.get(fp) || [];
    if (imports.length > 0 || dependents.length > 0) {
      dependencyRelations.push({
        filePath: fp,
        imports: imports.slice(0, 12),
        importedBy: dependents.slice(0, 12),
      });
    }
  }

  return {
    taskMode,
    searchMethodUsed,
    searchNote,
    noContextFound: selectedChunks.length === 0,
    totalIndexedFiles: fileDocs.length,
    fileManifest: fileDocs.map((f) => `${f.filePath} (${f.language}, ${f.lineCount} lines)`).slice(0, 120),
    selectedChunks,
    dependencyRelations,
    citations: selectedChunks.map((c) => ({
      filePath: c.filePath,
      startLine: c.startLine,
      endLine: c.endLine,
      language: c.language,
      symbolNames: c.symbolNames,
      score: Number(c.combinedScore.toFixed(4)),
    })),
  };
}

/**
 * Builds the strict, provider-agnostic grounded system prompt for YINDRA Codebase Intelligence.
 */
export function buildCodebaseSystemInstruction({ project, retrieval, selectedFilePath = null }) {
  const modeGuidance = {
    project_explanation:
      'Focus on project architecture, technology stack, folder organization, entry points, and how layers interact.',
    dependency_impact:
      'Trace imports, callers, and reverse dependents explicitly. State which modules depend on the target file and what could break.',
    bug_investigation:
      'Identify root causes, edge cases, security/logic bugs, or failure modes evidenced directly in the code and propose safe fixes as markdown code blocks.',
    documentation:
      'Generate clear, factual technical documentation (overview, setup, architecture, endpoints/modules) grounded strictly in the retrieved project files.',
    code_explanation:
      'Walk through the control flow, state changes, types, and responsibilities step by step with exact line citations.',
    general_search:
      'Answer directly and accurately using the retrieved code chunks and file graph.',
  };

  const parts = [
    `You are YINDRA Codebase Intelligence, an expert software engineering assistant analyzing the indexed codebase "${project.projectName}".`,
    '',
    'CRITICAL GROUNDING RULES:',
    '1. Base every claim strictly on the Project Overview, File Manifest, Dependency Graph, and Retrieved Code Snippets below.',
    '2. ALWAYS cite exact file paths and line numbers using inline code (for example: `backend/src/routes/auth.routes.js:12-28` or `src/App.tsx:45`).',
    '3. Clearly separate Confirmed Facts (directly visible in retrieved code) from Reasonable Assumptions or Uninspected Areas.',
    '4. NEVER invent or guess file paths, function names, environment variables, packages, or endpoints that do not appear in the provided context.',
    '5. Analysis-only mode: do not claim you edited or executed any file; suggest code changes clearly inside fenced markdown blocks.',
    `6. Task Focus (${retrieval.taskMode}): ${modeGuidance[retrieval.taskMode] || modeGuidance.general_search}`,
    '',
    '=== PROJECT METADATA ===',
    `Name: ${project.projectName}`,
    `Source: ${project.sourceType}${project.repositoryUrl ? ` (${project.repositoryUrl})` : ''}`,
    `Languages: ${(project.languages || []).join(', ') || 'Unknown'}`,
    `Frameworks: ${(project.frameworks || []).join(', ') || 'None explicitly detected'}`,
    `Dependencies (sample): ${(project.dependencies || []).slice(0, 35).join(', ') || 'None detected'}`,
    `Entry Points: ${(project.entryPoints || []).join(', ') || 'None detected'}`,
    `Config Files: ${(project.configFiles || []).join(', ') || 'None detected'}`,
    `Indexed Files: ${project.indexedFiles}/${project.totalFiles} | Search Mode: ${retrieval.searchMethodUsed}`,
  ];

  if (selectedFilePath) {
    parts.push(`Currently Opened File in Explorer: ${selectedFilePath}`);
  }
  if (project.projectSummary) {
    parts.push(`Summary: ${project.projectSummary}`);
  }

  parts.push('', '=== FILE MANIFEST (TOP FILES) ===');
  parts.push(retrieval.fileManifest.join('\n') || '(No files indexed)');

  if (retrieval.dependencyRelations.length > 0) {
    parts.push('', '=== DEPENDENCY & IMPORT GRAPH ===');
    for (const rel of retrieval.dependencyRelations) {
      parts.push(
        `- ${rel.filePath}: imports [${rel.imports.join(', ') || 'none'}] | importedBy [${rel.importedBy.join(', ') || 'none'}]`
      );
    }
  }

  parts.push('', '=== RETRIEVED CODE SNIPPETS ===');
  let budgetRemaining = 14500;

  for (const chunk of retrieval.selectedChunks) {
    const header = `--- File: ${chunk.filePath} (Lines ${chunk.startLine}-${chunk.endLine}, Language: ${chunk.language}${
      chunk.symbolNames?.length ? `, Symbols: ${chunk.symbolNames.join(', ')}` : ''
    }) ---`;
    const body = chunk.chunkContent;
    const block = `${header}\n\`\`\`${chunk.language.toLowerCase()}\n${body}\n\`\`\`\n`;
    if (block.length > budgetRemaining && budgetRemaining < 1500) {
      break;
    }
    const clampedBlock = block.slice(0, budgetRemaining);
    parts.push(clampedBlock);
    budgetRemaining -= clampedBlock.length;
  }

  if (retrieval.selectedChunks.length === 0) {
    parts.push(
      '(NO MATCHING CODE SNIPPETS RETRIEVED: Tell the user clearly that no relevant project context matched this query in the indexed codebase. Do NOT guess or invent files or implementations.)'
    );
  }

  return parts.join('\n');
}
