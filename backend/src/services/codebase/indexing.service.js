import crypto from 'node:crypto';
import { CodebaseChunk, CodebaseFile, CodebaseProject, Conversation } from '../../models/index.js';
import { envConfig } from '../../config/env.js';
import { buildChunkEmbeddingText, chunkSourceFile } from './chunker.service.js';
import {
  checkEmbeddingAvailability,
  isValidVector,
  processChunkEmbeddingBatches,
} from './embedding.service.js';
import { analyzeExtractedProject } from './projectAnalyzer.service.js';
import { invalidateProjectRetrievalCache } from './retrieval.service.js';

const ACTIVE_JOB_STATUSES = new Set([
  'queued',
  'downloading',
  'extracting',
  'scanning',
  'chunking',
  'embedding',
  'storing',
  'pending',
  'indexing',
]);

// Tracks active jobs in this Node process: projectId -> { jobId, abortController, promise }
const activeIndexingJobs = new Map();

export function isProjectIndexingActive(projectId) {
  return activeIndexingJobs.has(String(projectId));
}

export function isProjectStatusActive(status) {
  return ACTIVE_JOB_STATUSES.has(String(status || '').toLowerCase());
}

export function isProjectStatusCompleted(status) {
  const s = String(status || '').toLowerCase();
  return s === 'completed' || s === 'ready';
}

async function updateProjectProgress(projectId, updates) {
  await CodebaseProject.findByIdAndUpdate(projectId, {
    $set: {
      ...updates,
      lastProgressAt: new Date(),
    },
  });
}

/**
 * Requests cancellation of an in-flight indexing job cleanly between batches.
 */
export async function cancelCodebaseIndexing(projectId, userId) {
  const key = String(projectId);
  const active = activeIndexingJobs.get(key);

  await CodebaseProject.findOneAndUpdate(
    { _id: projectId, userId },
    {
      $set: {
        cancelRequested: true,
        statusMessage: 'Cancelling indexing after current batch...',
        lastProgressAt: new Date(),
      },
    }
  );

  if (active?.abortController) {
    active.abortController.abort();
    return { cancelled: true, wasRunning: true };
  }

  // Reconcile if project had stale active status in DB without a running worker
  const doc = await CodebaseProject.findOne({ _id: projectId, userId }).lean();
  if (doc && isProjectStatusActive(doc.status)) {
    const updated = await CodebaseProject.findByIdAndUpdate(
      projectId,
      {
        $set: {
          status: 'cancelled',
          currentStage: 'cancelled',
          statusMessage: 'Indexing cancelled. Any stored batches have been preserved.',
          lastProgressAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    ).lean();
    return { cancelled: true, wasRunning: false, project: updated };
  }

  return { cancelled: false, wasRunning: false, project: doc };
}

/**
 * Detects orphaned or crashed worker jobs (e.g. backend restarted mid-indexing) and converts them
 * cleanly into a recoverable `failed` state while preserving already-committed batches.
 */
export async function reconcileStaleCodebaseProject(projectDoc) {
  if (!projectDoc) return projectDoc;
  const projectIdStr = String(projectDoc._id);
  const isActiveState = isProjectStatusActive(projectDoc.status);
  if (!isActiveState) return projectDoc;

  if (isProjectIndexingActive(projectIdStr)) {
    return projectDoc;
  }

  const lastUpdateMs = new Date(
    projectDoc.lastProgressAt || projectDoc.updatedAt || projectDoc.createdAt || Date.now()
  ).getTime();
  // Give active background/external jobs a generous 45s progress grace window before marking stalled
  if (Date.now() - lastUpdateMs < 45000) {
    return projectDoc;
  }

  const [storedChunks, validEmbeddings, indexedFiles] = await Promise.all([
    CodebaseChunk.countDocuments({ projectId: projectDoc._id, userId: projectDoc.userId }),
    CodebaseChunk.countDocuments({
      projectId: projectDoc._id,
      userId: projectDoc.userId,
      embedding: { $exists: true, $ne: [] },
    }),
    CodebaseFile.countDocuments({
      projectId: projectDoc._id,
      userId: projectDoc.userId,
      indexingStatus: 'indexed',
    }),
  ]);

  const msg =
    storedChunks > 0
      ? `Indexing interrupted before completion (${validEmbeddings} embeddings saved). Click Re-index to resume.`
      : 'Indexing worker stopped unexpectedly before storing chunks. Click Re-index to retry.';

  const updated = await CodebaseProject.findByIdAndUpdate(
    projectDoc._id,
    {
      $set: {
        status: 'failed',
        currentStage: 'failed',
        storedChunks,
        generatedEmbeddings: validEmbeddings,
        indexedFiles,
        indexingError: msg,
        statusMessage: msg,
        lastProgressAt: new Date(),
      },
    },
    { returnDocument: 'after' }
  ).lean();

  return updated || projectDoc;
}

/**
 * Upserts a batch of chunk records safely by deterministic (projectId, fileId, chunkIndex) identity.
 */
async function upsertChunkBatch(chunkDocs) {
  if (!Array.isArray(chunkDocs) || chunkDocs.length === 0) return;

  const ops = chunkDocs.map((doc) => ({
    updateOne: {
      filter: {
        projectId: doc.projectId,
        fileId: doc.fileId,
        chunkIndex: doc.chunkIndex,
      },
      update: {
        $set: {
          userId: doc.userId,
          filePath: doc.filePath,
          chunkContent: doc.chunkContent,
          startLine: doc.startLine,
          endLine: doc.endLine,
          language: doc.language,
          symbolNames: doc.symbolNames,
          contentHash: doc.contentHash,
          embedding: doc.embedding,
          embeddingModel: doc.embeddingModel,
          indexedAt: new Date(),
        },
        $setOnInsert: {
          createdAt: doc.createdAt || new Date(),
        },
      },
      upsert: true,
    },
  }));

  await CodebaseChunk.bulkWrite(ops, { ordered: false });
}

/**
 * Runs static analysis, incremental content-hash diffing, controlled batch embedding,
 * per-batch MongoDB persistence, and final integrity verification.
 */
export async function runCodebaseIndexingPipeline({
  projectId,
  userId,
  projectName,
  extractedFiles = null,
}) {
  const jobKey = String(projectId);
  const existing = activeIndexingJobs.get(jobKey);
  if (existing?.promise) {
    return existing.promise;
  }

  const jobId = crypto.randomUUID();
  const abortController = new AbortController();

  const runPromise = (async () => {
    try {
      invalidateProjectRetrievalCache(projectId);

      await updateProjectProgress(projectId, {
        status: 'scanning',
        currentJobId: jobId,
        currentStage: 'scanning',
        cancelRequested: false,
        failedBatches: 0,
        indexingError: null,
        statusMessage: 'Scanning project source files and symbols...',
      });

      let sourceInputs = extractedFiles;
      const isReindexFromStored = !Array.isArray(sourceInputs);

      if (isReindexFromStored) {
        const storedFiles = await CodebaseFile.find({ projectId, userId })
          .select('filePath sizeBytes contentHash content')
          .lean();

        if (storedFiles.length === 0) {
          throw new Error(
            'No source files are stored for this project yet. Upload a ZIP archive or reconnect GitHub.'
          );
        }

        sourceInputs = storedFiles.map((f) => ({
          filePath: f.filePath,
          sizeBytes: f.sizeBytes,
          contentHash: f.contentHash,
          content: f.content,
        }));
      }

      const analysis = analyzeExtractedProject({
        projectName,
        extractedFiles: sourceInputs,
      });

      const analyzedFiles = analysis.analyzedFiles;
      const incomingPathSet = new Set(analyzedFiles.map((f) => f.filePath));

      await updateProjectProgress(projectId, {
        languages: analysis.languages,
        frameworks: analysis.frameworks,
        dependencies: analysis.dependencies,
        entryPoints: analysis.entryPoints,
        configFiles: analysis.configFiles,
        projectSummary: analysis.projectSummary,
        totalFiles: analyzedFiles.length,
        processedFiles: 0,
        skippedFiles: 0,
        failedFiles: 0,
        status: 'scanning',
        currentStage: 'scanning',
        statusMessage: `Scanning files: 0/${analyzedFiles.length}...`,
      });

      if (!isReindexFromStored) {
        const existingFiles = await CodebaseFile.find({ projectId, userId })
          .select('_id filePath')
          .lean();
        const removedFileIds = existingFiles
          .filter((f) => !incomingPathSet.has(f.filePath))
          .map((f) => f._id);

        if (removedFileIds.length > 0) {
          await Promise.all([
            CodebaseChunk.deleteMany({ projectId, userId, fileId: { $in: removedFileIds } }),
            CodebaseFile.deleteMany({ projectId, userId, _id: { $in: removedFileIds } }),
          ]);
        }
      }

      // Check existing DB files & chunks BEFORE overwriting indexingStatus so resume preserves completed files
      const existingFileDocs = await CodebaseFile.find({ projectId, userId })
        .select('_id filePath contentHash indexingStatus')
        .lean();
      const existingFileByPath = new Map(existingFileDocs.map((f) => [f.filePath, f]));

      // Persist/update CodebaseFile metadata in clean bulk batches of 50
      const FILE_UPSERT_BATCH = 50;
      let processedFiles = 0;
      for (let i = 0; i < analyzedFiles.length; i += FILE_UPSERT_BATCH) {
        if (abortController.signal.aborted) break;
        const slice = analyzedFiles.slice(i, i + FILE_UPSERT_BATCH);
        const fileOps = slice.map((file) => {
          const prev = existingFileByPath.get(file.filePath);
          const preserveIndexedStatus =
            prev && prev.contentHash === file.contentHash && prev.indexingStatus === 'indexed';
          return {
            updateOne: {
              filter: { projectId, filePath: file.filePath },
              update: {
                $set: {
                  userId,
                  directory: file.directory,
                  language: file.language,
                  sizeBytes: file.sizeBytes,
                  lineCount: file.lineCount,
                  contentHash: file.contentHash,
                  content: file.content,
                  imports: file.imports,
                  symbols: file.symbols,
                  indexingStatus: preserveIndexedStatus ? 'indexed' : 'pending',
                },
              },
              upsert: true,
            },
          };
        });

        await CodebaseFile.bulkWrite(fileOps, { ordered: false });
        processedFiles = Math.min(analyzedFiles.length, i + slice.length);
        await updateProjectProgress(projectId, {
          processedFiles,
          status: 'scanning',
          currentStage: 'scanning',
          statusMessage: `Scanning files: ${processedFiles}/${analyzedFiles.length}...`,
        });
      }

      if (abortController.signal.aborted) {
        await updateProjectProgress(projectId, {
          status: 'cancelled',
          currentStage: 'cancelled',
          statusMessage: 'Indexing cancelled during file scan.',
        });
        return { status: 'cancelled', jobId };
      }

      await updateProjectProgress(projectId, {
        status: 'chunking',
        currentStage: 'chunking',
        statusMessage: `Chunking ${analyzedFiles.length} source files and checking cached embeddings...`,
      });

      const refreshedFileDocs = await CodebaseFile.find({ projectId, userId })
        .select('_id filePath contentHash indexingStatus')
        .lean();
      const fileDocByPath = new Map(refreshedFileDocs.map((f) => [f.filePath, f]));

      // Load existing chunks with valid embeddings keyed by contentHash AND by fileId:chunkIndex
      const targetModelPrefix = envConfig.embeddingModel.split(':')[0].toLowerCase();
      const existingChunks = await CodebaseChunk.find({ projectId, userId })
        .select('_id fileId filePath chunkIndex contentHash embedding embeddingModel')
        .lean();

      const reusableByHash = new Map();
      const existingByFileAndIndex = new Map();

      for (const ec of existingChunks) {
        const hasValidVec = isValidVector(ec.embedding);
        const matchesModel =
          !ec.embeddingModel ||
          ec.embeddingModel.toLowerCase().startsWith(targetModelPrefix);

        existingByFileAndIndex.set(`${String(ec.fileId)}:${ec.chunkIndex}`, {
          contentHash: ec.contentHash,
          hasValidVec: hasValidVec && matchesModel,
        });

        if (ec.contentHash && hasValidVec && matchesModel) {
          reusableByHash.set(ec.contentHash, {
            embedding: ec.embedding,
            embeddingModel: ec.embeddingModel || envConfig.embeddingModel,
          });
        }
      }

      const cachedChunkDocsToSave = [];
      const pendingChunkDocs = [];
      const expectedChunkCountByFileId = new Map();
      const pendingFileIds = new Set();
      let totalPlannedChunks = 0;
      let skippedEmptyFiles = 0;
      let alreadyReadyChunksCount = 0;
      const filesAlreadyFullyReadyIds = [];

      for (const file of analyzedFiles) {
        const fDoc = fileDocByPath.get(file.filePath);
        if (!fDoc) continue;
        const fileIdStr = String(fDoc._id);

        const rawChunks = chunkSourceFile({
          filePath: file.filePath,
          language: file.language,
          content: file.content,
          symbols: file.symbols,
        });

        expectedChunkCountByFileId.set(fileIdStr, rawChunks.length);

        if (rawChunks.length === 0) {
          skippedEmptyFiles += 1;
          await Promise.all([
            CodebaseChunk.deleteMany({ projectId, fileId: fDoc._id }),
            CodebaseFile.findByIdAndUpdate(fDoc._id, { $set: { indexingStatus: 'skipped' } }),
          ]);
          continue;
        }

        // Delete any trailing chunk indexes if this file shrunk since previous index
        await CodebaseChunk.deleteMany({
          projectId,
          fileId: fDoc._id,
          chunkIndex: { $gte: rawChunks.length },
        });

        totalPlannedChunks += rawChunks.length;
        let fileMissingChunks = 0;

        for (const chunk of rawChunks) {
          const existingSlot = existingByFileAndIndex.get(`${fileIdStr}:${chunk.chunkIndex}`);
          if (existingSlot && existingSlot.contentHash === chunk.contentHash && existingSlot.hasValidVec) {
            alreadyReadyChunksCount += 1;
            continue;
          }

          const cached = reusableByHash.get(chunk.contentHash);
          const baseDoc = {
            projectId,
            userId,
            fileId: fDoc._id,
            filePath: chunk.filePath,
            chunkIndex: chunk.chunkIndex,
            chunkContent: chunk.chunkContent,
            startLine: chunk.startLine,
            endLine: chunk.endLine,
            language: chunk.language,
            symbolNames: chunk.symbolNames,
            contentHash: chunk.contentHash,
            createdAt: new Date(),
          };

          if (cached) {
            alreadyReadyChunksCount += 1;
            cachedChunkDocsToSave.push({
              ...baseDoc,
              embedding: cached.embedding,
              embeddingModel: cached.embeddingModel,
            });
          } else {
            fileMissingChunks += 1;
            pendingFileIds.add(fileIdStr);
            pendingChunkDocs.push({
              ...baseDoc,
              _embedText: buildChunkEmbeddingText(chunk),
            });
          }
        }

        if (fileMissingChunks === 0) {
          filesAlreadyFullyReadyIds.push(fDoc._id);
        }
      }

      // Immediately store cached chunks & mark already-complete files
      if (cachedChunkDocsToSave.length > 0) {
        for (let i = 0; i < cachedChunkDocsToSave.length; i += 100) {
          await upsertChunkBatch(cachedChunkDocsToSave.slice(i, i + 100));
        }
      }
      if (filesAlreadyFullyReadyIds.length > 0) {
        await CodebaseFile.updateMany(
          { _id: { $in: filesAlreadyFullyReadyIds }, projectId },
          { $set: { indexingStatus: 'indexed' } }
        );
      }

      // If any file had pending chunks, ensure it's marked pending until its chunks finish
      if (pendingFileIds.size > 0) {
        await CodebaseFile.updateMany(
          { _id: { $in: Array.from(pendingFileIds) }, projectId },
          { $set: { indexingStatus: 'pending' } }
        );
      }

      const [initialStoredChunks, initialIndexedFiles] = await Promise.all([
        CodebaseChunk.countDocuments({ projectId, userId }),
        CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'indexed' }),
      ]);

      await updateProjectProgress(projectId, {
        status: pendingChunkDocs.length > 0 ? 'embedding' : 'storing',
        currentStage: pendingChunkDocs.length > 0 ? 'embedding' : 'storing',
        totalFiles: analyzedFiles.length,
        processedFiles: analyzedFiles.length,
        skippedFiles: skippedEmptyFiles,
        indexedFiles: initialIndexedFiles,
        totalChunks: totalPlannedChunks,
        totalEmbeddingOps: pendingChunkDocs.length,
        generatedEmbeddings: alreadyReadyChunksCount,
        storedChunks: initialStoredChunks,
        statusMessage:
          pendingChunkDocs.length > 0
            ? `Generating embeddings: ${alreadyReadyChunksCount}/${totalPlannedChunks} · Stored chunks: ${initialStoredChunks}`
            : `All ${totalPlannedChunks} chunks already cached. Verifying storage...`,
      });

      // Verify Ollama + model availability BEFORE launching batch loop
      let usedModelName = envConfig.embeddingModel;
      let batchSummary = {
        available: true,
        failedBatches: 0,
        error: null,
        cancelled: false,
      };

      if (pendingChunkDocs.length > 0) {
        const availCheck = await checkEmbeddingAvailability();
        if (!availCheck.available) {
          throw new Error(availCheck.reason);
        }
        usedModelName = availCheck.model;

        // Track remaining chunk indexes needed per fileId so we mark files `indexed` incrementally!
        const remainingCountByFileId = new Map();
        for (const p of pendingChunkDocs) {
          const fid = String(p.fileId);
          remainingCountByFileId.set(fid, (remainingCountByFileId.get(fid) || 0) + 1);
        }

        let cumulativeStored = initialStoredChunks;
        let cumulativeEmbedded = alreadyReadyChunksCount;
        let indexedFilesRunning = initialIndexedFiles;
        let failedBatchesCount = 0;

        batchSummary = await processChunkEmbeddingBatches({
          items: pendingChunkDocs,
          getText: (item) => item._embedText,
          signal: abortController.signal,
          onBatchSuccess: async ({ batchItems, vectors, model }) => {
            // 1. Validate & prepare chunk documents for this completed batch
            const docsToInsert = batchItems.map((item, idx) => {
              const { _embedText, ...chunkFields } = item;
              return {
                ...chunkFields,
                embedding: vectors[idx],
                embeddingModel: model,
              };
            });

            // 2. Persist this batch immediately into MongoDB
            await upsertChunkBatch(docsToInsert);

            // 3. Mark any files whose final chunk was included in this batch as `indexed`
            const newlyCompletedFileIds = [];
            for (const item of batchItems) {
              const fid = String(item.fileId);
              const left = (remainingCountByFileId.get(fid) || 1) - 1;
              remainingCountByFileId.set(fid, left);
              if (left === 0) {
                newlyCompletedFileIds.push(item.fileId);
              }
            }

            if (newlyCompletedFileIds.length > 0) {
              await CodebaseFile.updateMany(
                { _id: { $in: newlyCompletedFileIds }, projectId },
                { $set: { indexingStatus: 'indexed' } }
              );
              indexedFilesRunning += newlyCompletedFileIds.length;
            }

            cumulativeStored += docsToInsert.length;
            cumulativeEmbedded += vectors.length;

            // Check DB cancellation flag gracefully between batches
            const latestFlag = await CodebaseProject.findById(projectId)
              .select('cancelRequested')
              .lean();
            if (latestFlag?.cancelRequested) {
              abortController.abort();
            }

            await updateProjectProgress(projectId, {
              status: 'embedding',
              currentStage: 'embedding',
              indexedFiles: Math.min(analyzedFiles.length, indexedFilesRunning),
              generatedEmbeddings: Math.min(totalPlannedChunks, cumulativeEmbedded),
              storedChunks: Math.min(totalPlannedChunks, cumulativeStored),
              failedBatches: failedBatchesCount,
              statusMessage: `Generating embeddings: ${Math.min(
                totalPlannedChunks,
                cumulativeEmbedded
              )}/${totalPlannedChunks} · Stored chunks: ${Math.min(
                totalPlannedChunks,
                cumulativeStored
              )} · Files: ${Math.min(analyzedFiles.length, indexedFilesRunning)}/${analyzedFiles.length}`,
            });
          },
          onBatchError: async ({ batchIndex, totalBatches, error, failedBatches }) => {
            failedBatchesCount = failedBatches;
            await updateProjectProgress(projectId, {
              failedBatches: failedBatchesCount,
              indexingError: `Batch ${batchIndex + 1}/${totalBatches} failed: ${error}`,
            });
          },
        });
      }

      if (batchSummary.cancelled || abortController.signal.aborted) {
        const [savedCount, validVecCount, indexedCount] = await Promise.all([
          CodebaseChunk.countDocuments({ projectId, userId }),
          CodebaseChunk.countDocuments({ projectId, userId, embedding: { $exists: true, $ne: [] } }),
          CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'indexed' }),
        ]);

        await updateProjectProgress(projectId, {
          status: 'cancelled',
          currentStage: 'cancelled',
          indexedFiles: indexedCount,
          storedChunks: savedCount,
          generatedEmbeddings: validVecCount,
          totalChunks: totalPlannedChunks,
          statusMessage: `Indexing cancelled. ${validVecCount}/${totalPlannedChunks} embeddings preserved in MongoDB.`,
        });
        return { status: 'cancelled', jobId, storedChunks: savedCount, validEmbeddings: validVecCount };
      }

      // Final verification against live MongoDB records
      await updateProjectProgress(projectId, {
        status: 'storing',
        currentStage: 'storing',
        statusMessage: 'Verifying stored code chunks and vector embeddings in MongoDB...',
      });

      const [finalTotalChunks, embeddedChunkCount, finalIndexedFiles, finalSkippedFiles, finalFailedFiles] =
        await Promise.all([
          CodebaseChunk.countDocuments({ projectId, userId }),
          CodebaseChunk.countDocuments({ projectId, userId, embedding: { $exists: true, $ne: [] } }),
          CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'indexed' }),
          CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'skipped' }),
          CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'failed' }),
        ]);

      // Verify completion integrity strictly
      const hasFailedBatches = Number(batchSummary.failedBatches || 0) > 0;
      const missingExpectedEmbeddings =
        totalPlannedChunks > 0 && embeddedChunkCount < totalPlannedChunks;

      if (hasFailedBatches || missingExpectedEmbeddings || finalTotalChunks === 0) {
        const reason =
          batchSummary.error ||
          (finalTotalChunks === 0
            ? 'No code chunks were generated from the repository source files.'
            : `Incomplete embedding storage: ${embeddedChunkCount}/${totalPlannedChunks} vectors stored (${batchSummary.failedBatches || 0} batch failures). Prior chunks are preserved; click Re-index to retry remaining chunks.`);

        await updateProjectProgress(projectId, {
          status: 'failed',
          currentStage: 'failed',
          totalFiles: analyzedFiles.length,
          processedFiles: analyzedFiles.length,
          indexedFiles: finalIndexedFiles,
          skippedFiles: finalSkippedFiles,
          failedFiles: finalFailedFiles,
          totalChunks: Math.max(totalPlannedChunks, finalTotalChunks),
          storedChunks: finalTotalChunks,
          generatedEmbeddings: embeddedChunkCount,
          failedBatches: Number(batchSummary.failedBatches || 0),
          vectorSearchMode:
            embeddedChunkCount > 0
              ? envConfig.atlasVectorSearchEnabled
                ? 'atlas_vector'
                : 'cosine_local'
              : 'pending',
          indexingError: reason,
          statusMessage: reason,
        });

        return {
          status: 'failed',
          jobId,
          totalFiles: analyzedFiles.length,
          indexedFiles: finalIndexedFiles,
          totalChunks: finalTotalChunks,
          embeddedChunks: embeddedChunkCount,
          failedBatches: Number(batchSummary.failedBatches || 0),
          error: reason,
        };
      }

      const vectorSearchMode = envConfig.atlasVectorSearchEnabled ? 'atlas_vector' : 'cosine_local';
      const finalStatusMessage = `Indexed ${finalIndexedFiles} files (${finalTotalChunks} chunks · ${embeddedChunkCount} vectors via ${usedModelName}, mode: ${vectorSearchMode}).`;

      await updateProjectProgress(projectId, {
        status: 'completed',
        currentStage: 'completed',
        statusMessage: finalStatusMessage,
        totalFiles: analyzedFiles.length,
        processedFiles: analyzedFiles.length,
        indexedFiles: finalIndexedFiles,
        skippedFiles: finalSkippedFiles,
        failedFiles: finalFailedFiles,
        totalChunks: finalTotalChunks,
        storedChunks: finalTotalChunks,
        generatedEmbeddings: embeddedChunkCount,
        totalEmbeddingOps: pendingChunkDocs.length,
        failedBatches: 0,
        embeddingProvider: envConfig.embeddingProvider,
        embeddingModel: usedModelName,
        vectorSearchMode,
        indexingError: null,
        lastIndexedAt: new Date(),
      });

      return {
        status: 'completed',
        jobId,
        totalFiles: analyzedFiles.length,
        indexedFiles: finalIndexedFiles,
        totalChunks: finalTotalChunks,
        embeddedChunks: embeddedChunkCount,
        vectorSearchMode,
        reusedCachedChunks: alreadyReadyChunksCount,
        newlyEmbeddedChunks: pendingChunkDocs.length,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Codebase indexing failed';
      console.error(`[codebase:indexing] Job ${jobId} failed for project ${projectId}:`, errMsg);

      const [savedCount, validVecCount, indexedCount] = await Promise.all([
        CodebaseChunk.countDocuments({ projectId, userId }).catch(() => 0),
        CodebaseChunk.countDocuments({
          projectId,
          userId,
          embedding: { $exists: true, $ne: [] },
        }).catch(() => 0),
        CodebaseFile.countDocuments({ projectId, userId, indexingStatus: 'indexed' }).catch(() => 0),
      ]);

      await updateProjectProgress(projectId, {
        status: 'failed',
        currentStage: 'failed',
        indexedFiles: indexedCount,
        storedChunks: savedCount,
        generatedEmbeddings: validVecCount,
        statusMessage: errMsg,
        indexingError: errMsg,
      }).catch(() => {});
      throw err;
    } finally {
      activeIndexingJobs.delete(jobKey);
    }
  })();

  activeIndexingJobs.set(jobKey, { jobId, abortController, promise: runPromise });
  return runPromise;
}

/**
 * Triggers codebase indexing asynchronously in the background without blocking HTTP responses.
 */
export function enqueueCodebaseIndexing(params) {
  setImmediate(() => {
    runCodebaseIndexingPipeline(params).catch((err) => {
      console.error('[codebase:indexing] Background job error:', err?.message || err);
    });
  });
}

/**
 * Atomically deletes a codebase project along with all stored files, chunks, caches, and conversation links.
 */
export async function deleteCodebaseProjectData({ projectId, userId }) {
  const active = activeIndexingJobs.get(String(projectId));
  if (active?.abortController) {
    active.abortController.abort();
  }
  invalidateProjectRetrievalCache(projectId);

  await Promise.all([
    CodebaseChunk.deleteMany({ projectId, userId }),
    CodebaseFile.deleteMany({ projectId, userId }),
    Conversation.updateMany(
      { userId, codebaseProjectId: projectId },
      { $set: { codebaseProjectId: null } }
    ),
  ]);

  const deleted = await CodebaseProject.findOneAndDelete({ _id: projectId, userId });
  return deleted;
}
