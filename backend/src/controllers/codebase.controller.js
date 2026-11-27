import path from 'node:path';
import mongoose from 'mongoose';
import { connectDB } from '../config/database.js';
import { envConfig } from '../config/env.js';
import {
  CodebaseChunk,
  CodebaseFile,
  CodebaseProject,
  Conversation,
  Message,
} from '../models/index.js';
import { executeProviderStream } from '../services/ai/aiProvider.service.js';
import { validateProviderAndModel } from '../services/ai/models.service.js';
import { resolveMessagesWithAttachments } from '../services/attachments/attachmentStorage.service.js';
import { checkEmbeddingAvailability } from '../services/codebase/embedding.service.js';
import {
  cancelCodebaseIndexing,
  deleteCodebaseProjectData,
  enqueueCodebaseIndexing,
  isProjectIndexingActive,
  isProjectStatusActive,
  isProjectStatusCompleted,
  reconcileStaleCodebaseProject,
} from '../services/codebase/indexing.service.js';
import { buildFileTree } from '../services/codebase/projectAnalyzer.service.js';
import {
  buildCodebaseSystemInstruction,
  getAtlasVectorSetupGuide,
  retrieveCodebaseContext,
} from '../services/codebase/retrieval.service.js';
import {
  extractSafeZipSourceFiles,
  fetchPublicGithubArchive,
  parsePublicGithubUrl,
} from '../services/codebase/zipExtractor.service.js';
import { sanitizePlainText, stripUnsafeMongoKeys } from '../utils/sanitize.js';
import {
  deriveConversationTitle,
  serializeCodebaseFileSummary,
  serializeCodebaseProject,
} from '../utils/serializers.js';
import {
  codebaseChatSchema,
  connectGithubProjectSchema,
} from '../validators/codebase.validator.js';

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

async function findOwnedCodebaseProject(projectId, userId, isAdmin = false) {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    return { ok: false, status: 400, error: 'Invalid codebase project ID.' };
  }

  await connectDB();
  const project = await CodebaseProject.findById(projectId).lean();
  if (!project) {
    return { ok: false, status: 404, error: 'Codebase project not found.' };
  }

  if (!isAdmin && String(project.userId) !== String(userId)) {
    return { ok: false, status: 403, error: 'You do not have access to this codebase project.' };
  }

  return { ok: true, project };
}

function deriveProjectNameFromZipFilename(filename, providedName) {
  const cleanProvided = sanitizePlainText(providedName || '', 120);
  if (cleanProvided) return cleanProvided;
  const base = path.posix.basename(String(filename || 'project.zip')).replace(/\.zip$/i, '');
  return sanitizePlainText(base, 120) || 'Uploaded Project';
}

function encodeCitationsHeader(citations) {
  try {
    const compact = (citations || []).slice(0, 8).map((c) => ({
      filePath: c.filePath,
      startLine: c.startLine,
      endLine: c.endLine,
    }));
    const encoded = encodeURIComponent(JSON.stringify(compact));
    return encoded.length <= 3500 ? encoded : encodeURIComponent(JSON.stringify(compact.slice(0, 4)));
  } catch {
    return '';
  }
}

export async function uploadCodebaseZip(req, res, next) {
  try {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      return res.status(400).json({ error: 'Expected multipart/form-data ZIP upload.' });
    }

    const maxBodyBytes = envConfig.codebaseMaxZipBytes + 1024 * 1024;
    let rawBuffer;
    try {
      rawBuffer = await readRawRequestBody(req, maxBodyBytes);
    } catch (readErr) {
      if (readErr instanceof Error && readErr.message === 'PAYLOAD_TOO_LARGE') {
        return res.status(413).json({
          error: `ZIP upload exceeds the maximum size of ${Math.round(envConfig.codebaseMaxZipBytes / (1024 * 1024))} MB.`,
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
      return res.status(400).json({ error: 'Unable to parse uploaded multipart form data.' });
    }

    let archiveFile = null;
    for (const key of ['archive', 'file', 'zip', 'project']) {
      const candidate = formData.get(key);
      if (candidate && typeof candidate === 'object' && typeof candidate.arrayBuffer === 'function') {
        archiveFile = candidate;
        break;
      }
    }

    if (!archiveFile) {
      for (const [, val] of formData.entries()) {
        if (val && typeof val === 'object' && typeof val.arrayBuffer === 'function') {
          archiveFile = val;
          break;
        }
      }
    }

    if (!archiveFile) {
      return res.status(400).json({ error: 'No ZIP file provided.' });
    }

    const filename = String(archiveFile.name || 'project.zip');
    if (!filename.toLowerCase().endsWith('.zip')) {
      return res.status(400).json({ error: 'Only .zip project archives are supported.' });
    }

    const zipBuffer = Buffer.from(await archiveFile.arrayBuffer());
    let extractedFiles;
    try {
      extractedFiles = await extractSafeZipSourceFiles(zipBuffer);
    } catch (extractErr) {
      return res.status(400).json({
        error: extractErr instanceof Error ? extractErr.message : 'Invalid ZIP archive.',
      });
    }

    const providedName = formData.get('projectName');
    const projectName = deriveProjectNameFromZipFilename(
      filename,
      typeof providedName === 'string' ? providedName : ''
    );

    await connectDB();

    const created = await CodebaseProject.create({
      userId: req.auth.user.id,
      projectName,
      sourceType: 'zip',
      repositoryUrl: null,
      branch: null,
      status: 'queued',
      currentStage: 'queued',
      statusMessage: `Extracted ${extractedFiles.length} source files. Queued for chunking & embedding...`,
      totalFiles: extractedFiles.length,
      processedFiles: 0,
      skippedFiles: 0,
      failedFiles: 0,
      indexedFiles: 0,
      totalChunks: 0,
      totalEmbeddingOps: 0,
      generatedEmbeddings: 0,
      storedChunks: 0,
      embeddingProvider: envConfig.embeddingProvider,
      embeddingModel: envConfig.embeddingModel,
      vectorSearchMode: 'pending',
      lastProgressAt: new Date(),
    });

    enqueueCodebaseIndexing({
      projectId: created._id,
      userId: req.auth.user.id,
      projectName,
      extractedFiles,
    });

    return res.status(202).json({
      project: serializeCodebaseProject(created.toObject()),
    });
  } catch (err) {
    return next(err);
  }
}

export async function connectGithubRepo(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = connectGithubProjectSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid GitHub repository request.',
      });
    }

    let parsedUrl;
    try {
      parsedUrl = parsePublicGithubUrl(parsed.data.repositoryUrl);
    } catch (urlErr) {
      return res.status(400).json({
        error: urlErr instanceof Error ? urlErr.message : 'Invalid public GitHub repository URL.',
      });
    }

    let fetchedArchive;
    try {
      fetchedArchive = await fetchPublicGithubArchive({
        repositoryUrl: parsedUrl.canonicalUrl,
        branch: parsed.data.branch || parsedUrl.branchFromUrl || null,
      });
    } catch (fetchErr) {
      const msg =
        fetchErr instanceof Error ? fetchErr.message : 'Failed to download GitHub repository archive.';
      const status = msg.toLowerCase().includes('not found') ? 404 : 400;
      return res.status(status).json({ error: msg });
    }

    let extractedFiles;
    try {
      extractedFiles = await extractSafeZipSourceFiles(fetchedArchive.zipBuffer);
    } catch (extractErr) {
      return res.status(400).json({
        error:
          extractErr instanceof Error
            ? extractErr.message
            : 'Unable to extract source files from GitHub archive.',
      });
    }

    const projectName =
      sanitizePlainText(parsed.data.projectName || '', 120) ||
      sanitizePlainText(fetchedArchive.repoName, 120) ||
      'GitHub Repository';

    await connectDB();

    const created = await CodebaseProject.create({
      userId: req.auth.user.id,
      projectName,
      sourceType: 'github',
      repositoryUrl: fetchedArchive.canonicalUrl,
      branch: fetchedArchive.resolvedBranch,
      status: 'queued',
      currentStage: 'queued',
      statusMessage: `Fetched ${extractedFiles.length} files from ${fetchedArchive.canonicalUrl}. Queued for indexing...`,
      totalFiles: extractedFiles.length,
      processedFiles: 0,
      skippedFiles: 0,
      failedFiles: 0,
      indexedFiles: 0,
      totalChunks: 0,
      totalEmbeddingOps: 0,
      generatedEmbeddings: 0,
      storedChunks: 0,
      embeddingProvider: envConfig.embeddingProvider,
      embeddingModel: envConfig.embeddingModel,
      vectorSearchMode: 'pending',
      lastProgressAt: new Date(),
    });

    enqueueCodebaseIndexing({
      projectId: created._id,
      userId: req.auth.user.id,
      projectName,
      extractedFiles,
    });

    return res.status(202).json({
      project: serializeCodebaseProject(created.toObject()),
    });
  } catch (err) {
    return next(err);
  }
}

export async function listCodebaseProjects(req, res, next) {
  try {
    await connectDB();
    const docs = await CodebaseProject.find({ userId: req.auth.user.id })
      .sort({ updatedAt: -1 })
      .lean();

    const reconciled = await Promise.all(docs.map((doc) => reconcileStaleCodebaseProject(doc)));

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      projects: reconciled.map(serializeCodebaseProject),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCodebaseProject(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const project = await reconcileStaleCodebaseProject(check.project);

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      project: serializeCodebaseProject(project),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCodebaseFiles(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const filePathParam =
      typeof req.query.filePath === 'string' && req.query.filePath.trim()
        ? req.query.filePath.trim()
        : null;

    if (filePathParam) {
      const fileDoc = await CodebaseFile.findOne({
        projectId: check.project._id,
        userId: check.project.userId,
        filePath: filePathParam,
      }).lean();

      if (!fileDoc) {
        return res.status(404).json({ error: `File "${filePathParam}" not found in project.` });
      }

      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.status(200).json({
        file: {
          ...serializeCodebaseFileSummary(fileDoc),
          content: fileDoc.content,
          imports: fileDoc.imports || [],
          symbols: fileDoc.symbols || [],
        },
      });
    }

    const search =
      typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let files = await CodebaseFile.find({
      projectId: check.project._id,
      userId: check.project.userId,
    })
      .select('filePath directory language sizeBytes lineCount indexingStatus updatedAt')
      .sort({ filePath: 1 })
      .lean();

    if (search) {
      files = files.filter((f) => f.filePath.toLowerCase().includes(search));
    }

    const serializedFiles = files.map(serializeCodebaseFileSummary);
    const tree = buildFileTree(serializedFiles);

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      files: serializedFiles,
      tree,
      totalCount: serializedFiles.length,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCodebaseStatus(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const project = await reconcileStaleCodebaseProject(check.project);
    const indexingActive = isProjectIndexingActive(project._id);
    const lastProgressMs = new Date(
      project.lastProgressAt || project.updatedAt || project.createdAt || Date.now()
    ).getTime();
    const stalled =
      indexingActive &&
      isProjectStatusActive(project.status) &&
      Date.now() - lastProgressMs > envConfig.codebaseStallThresholdMs;

    const embeddingHealth = await checkEmbeddingAvailability();

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      project: serializeCodebaseProject(project),
      indexingActive,
      stalled,
      embeddingHealth,
      atlasVectorSearch: {
        enabled: envConfig.atlasVectorSearchEnabled,
        indexName: envConfig.atlasVectorIndexName,
        modeActive: project.vectorSearchMode,
        setupGuide: getAtlasVectorSetupGuide(),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function triggerCodebaseReindex(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    if (isProjectIndexingActive(check.project._id)) {
      return res.status(202).json({
        project: serializeCodebaseProject(check.project),
        message: 'Indexing is already running for this project.',
      });
    }

    const refreshed = await CodebaseProject.findByIdAndUpdate(
      check.project._id,
      {
        $set: {
          status: 'queued',
          currentStage: 'queued',
          cancelRequested: false,
          failedBatches: 0,
          statusMessage: 'Re-indexing queued (already-stored chunks will be preserved & reused)...',
          indexingError: null,
          lastProgressAt: new Date(),
        },
      },
      { returnDocument: 'after' }
    ).lean();

    enqueueCodebaseIndexing({
      projectId: check.project._id,
      userId: check.project.userId,
      projectName: check.project.projectName,
      extractedFiles: null, // Re-uses stored CodebaseFile records + content-hash chunk cache
    });

    return res.status(202).json({
      project: serializeCodebaseProject(refreshed || check.project),
    });
  } catch (err) {
    return next(err);
  }
}

export async function cancelCodebaseProjectJob(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const outcome = await cancelCodebaseIndexing(check.project._id, check.project.userId);
    const updatedProject =
      outcome.project || (await CodebaseProject.findById(check.project._id).lean());

    return res.status(200).json({
      cancelled: outcome.cancelled,
      project: updatedProject ? serializeCodebaseProject(updatedProject) : null,
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteCodebaseProject(req, res, next) {
  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    await deleteCodebaseProjectData({
      projectId: check.project._id,
      userId: check.project.userId,
    });

    return res.status(200).json({ success: true });
  } catch (err) {
    return next(err);
  }
}

export async function streamCodebaseChat(req, res) {
  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', onResponseClose);

  try {
    const check = await findOwnedCodebaseProject(
      req.params.projectId,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!check.ok) {
      return res.status(check.status).json({ error: check.error });
    }

    const project = await reconcileStaleCodebaseProject(check.project);

    const storedChunkCount = await CodebaseChunk.countDocuments({
      projectId: project._id,
      userId: project.userId,
    });

    if (!isProjectStatusCompleted(project.status)) {
      if (isProjectStatusActive(project.status)) {
        return res.status(409).json({
          error: 'Your project is still being indexed. Please wait until indexing is complete.',
          code: 'INDEXING_IN_PROGRESS',
        });
      }
      if (storedChunkCount === 0) {
        return res.status(409).json({
          error:
            project.indexingError ||
            'Project indexing has not completed yet and no code chunks are stored. Please retry indexing first.',
          code: 'INDEXING_INCOMPLETE',
        });
      }
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = codebaseChatSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid codebase chat request.',
      });
    }

    let validatedTarget;
    try {
      validatedTarget = validateProviderAndModel(parsed.data.provider, parsed.data.model);
    } catch (validationErr) {
      return res.status(400).json({
        error: validationErr instanceof Error ? validationErr.message : 'Invalid provider or model.',
      });
    }

    const {
      messages: rawMessages,
      question,
      conversationId = null,
      selectedFilePath = null,
      saveMessages = true,
      createConversationIfMissing = true,
    } = parsed.data;

    const messages =
      Array.isArray(rawMessages) && rawMessages.length > 0
        ? rawMessages
        : [{ role: 'user', content: String(question || '').trim() }];

    let resolvedConversationId = null;
    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({ error: 'Invalid conversation ID.' });
      }
      const conv = await Conversation.findOne({
        _id: conversationId,
        userId: req.auth.user.id,
      }).lean();
      if (!conv) {
        return res.status(404).json({ error: 'Conversation not found.' });
      }
      resolvedConversationId = String(conv._id);
    }

    const latestUserMsg = [...messages].reverse().find((m) => m.role === 'user') || messages[messages.length - 1];
    const queryText = latestUserMsg?.content || '';

    const retrieval = await retrieveCodebaseContext({
      project,
      query: queryText,
      selectedFilePath,
      limit: 10,
    });

    const systemInstruction = buildCodebaseSystemInstruction({
      project,
      retrieval,
      selectedFilePath,
    });

    const resolvedMessages = await resolveMessagesWithAttachments({
      userId: req.auth.user.id,
      conversationId: resolvedConversationId,
      messages,
      includeImages: false,
    });

    // Execute stream and obtain first chunk BEFORE mutating MongoDB so failed AI calls never create orphaned user-only chats
    const providerResult = await executeProviderStream({
      provider: validatedTarget.provider,
      model: validatedTarget.model,
      messages: resolvedMessages,
      systemInstruction,
      signal: abortController.signal,
    });

    const iterator = providerResult.stream[Symbol.asyncIterator]();
    const firstChunk = await iterator.next();

    const userCreatedAt = new Date();
    let createdNewConversation = false;
    let savedUserMsgId = null;

    if (!resolvedConversationId && createConversationIfMissing && saveMessages) {
      const titleSeed = `[${project.projectName}] ${queryText}`;
      const createdConv = await Conversation.create({
        userId: req.auth.user.id,
        title: deriveConversationTitle(titleSeed),
        provider: validatedTarget.provider,
        selectedModel: validatedTarget.model,
        chatMode: 'ask',
        isArchived: false,
        codebaseProjectId: project._id,
        contextType: 'codebase',
        lastMessageAt: userCreatedAt,
      });
      resolvedConversationId = String(createdConv._id);
      createdNewConversation = true;
    }

    if (resolvedConversationId && saveMessages && latestUserMsg?.role === 'user') {
      const userMsgDoc = await Message.create({
        conversationId: resolvedConversationId,
        userId: req.auth.user.id,
        role: 'user',
        content: queryText,
        mode: 'ask',
        createdAt: userCreatedAt,
      });
      savedUserMsgId = String(userMsgDoc._id);
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-AI-Provider', validatedTarget.provider);
    res.setHeader('X-AI-Model', validatedTarget.model);
    res.setHeader('X-Codebase-Project-Id', String(project._id));
    res.setHeader('X-Codebase-Search-Mode', retrieval.searchMethodUsed);
    if (retrieval.noContextFound) {
      res.setHeader('X-Codebase-No-Context', 'true');
    }
    const citationsHeader = encodeCitationsHeader(retrieval.citations);
    if (citationsHeader) {
      res.setHeader('X-Codebase-Citations', citationsHeader);
    }
    if (resolvedConversationId) {
      res.setHeader('X-Conversation-Id', resolvedConversationId);
    }
    if (savedUserMsgId) {
      res.setHeader('X-User-Message-Id', savedUserMsgId);
    }
    res.flushHeaders?.();

    let accumulatedText = '';
    let hadError = false;

    try {
      if (!firstChunk.done && firstChunk.value && !abortController.signal.aborted) {
        accumulatedText += firstChunk.value;
        res.write(firstChunk.value);
      }

      if (!firstChunk.done) {
        while (!abortController.signal.aborted && !res.writableEnded) {
          const nextChunk = await iterator.next();
          if (nextChunk.done || abortController.signal.aborted || res.writableEnded) break;
          if (nextChunk.value) {
            accumulatedText += nextChunk.value;
            res.write(nextChunk.value);
          }
        }
      }
    } catch (streamErr) {
      if (!abortController.signal.aborted) {
        hadError = true;
      }
      if (!abortController.signal.aborted && !res.writableEnded) {
        res.write(
          `\n\n[Stream interrupted: ${streamErr instanceof Error ? streamErr.message : 'Stream error'}]`
        );
      }
    } finally {
      try {
        await iterator.return?.();
      } catch {
        // Safe cleanup
      }

      const trimmedText = accumulatedText.trim();
      const shouldPersistAssistant =
        Boolean(resolvedConversationId) &&
        Boolean(saveMessages) &&
        trimmedText.length > 0 &&
        (!hadError || trimmedText.length >= 20);

      if (shouldPersistAssistant) {
        try {
          await connectDB();
          const assistantCreatedAt = new Date(
            Math.max(Date.now(), userCreatedAt.getTime() + 1)
          );
          await Message.create({
            conversationId: resolvedConversationId,
            userId: req.auth.user.id,
            role: 'assistant',
            content: accumulatedText,
            provider: validatedTarget.provider,
            model: validatedTarget.model,
            mode: 'ask',
            createdAt: assistantCreatedAt,
          });

          await Conversation.updateOne(
            { _id: resolvedConversationId },
            {
              $set: {
                provider: validatedTarget.provider,
                selectedModel: validatedTarget.model,
                codebaseProjectId: project._id,
                contextType: 'codebase',
                lastMessageAt: assistantCreatedAt,
              },
            }
          );
        } catch (dbErr) {
          console.error(
            '[codebase:chat] Failed to persist assistant response:',
            dbErr instanceof Error ? dbErr.message : dbErr
          );
        }
      } else if (saveMessages && createdNewConversation && resolvedConversationId && !trimmedText) {
        // Never leave a brand-new conversation containing only a user message with zero assistant content
        await Promise.allSettled([
          Message.deleteMany({ conversationId: resolvedConversationId }),
          Conversation.deleteOne({ _id: resolvedConversationId }),
        ]);
      } else if (saveMessages && savedUserMsgId && !trimmedText) {
        await Message.deleteOne({ _id: savedUserMsgId }).catch(() => {});
      }

      if (!res.writableEnded) {
        res.end();
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Codebase chat request failed.';
    if (!res.headersSent) {
      return res.status(500).json({ error: msg });
    }
    if (!res.writableEnded) {
      res.end();
    }
  } finally {
    res.off('close', onResponseClose);
  }
}
