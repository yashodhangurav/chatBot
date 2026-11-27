import mongoose from 'mongoose';
import { connectDB } from '../config/database.js';
import { Attachment, CodebaseChunk, CodebaseProject, Conversation, Message } from '../models/index.js';
import { validateConversationOwnership } from '../middleware/auth.middleware.js';
import {
  executeProviderStream,
  getAvailableModelsStatus,
  getEffectiveModelCapabilities,
} from '../services/ai/aiProvider.service.js';
import { validateProviderAndModel } from '../services/ai/models.service.js';
import { resolveMessagesWithAttachments } from '../services/attachments/attachmentStorage.service.js';
import {
  isProjectStatusActive,
  isProjectStatusCompleted,
  reconcileStaleCodebaseProject,
} from '../services/codebase/indexing.service.js';
import {
  buildCodebaseSystemInstruction,
  retrieveCodebaseContext,
} from '../services/codebase/retrieval.service.js';
import { collectProjectContext } from '../services/agent/contextManager.service.js';
import { createDefaultToolRegistry } from '../services/agent/tools.service.js';
import {
  resumeAgentRunAfterApproval,
  startAgentRun,
} from '../services/agent/agentLoop.service.js';
import { loadPausedAgentRun } from '../services/agent/runStore.service.js';
import { stripUnsafeMongoKeys } from '../utils/sanitize.js';
import { deriveConversationTitle } from '../utils/serializers.js';
import { isConversationUnlocked } from '../utils/tokens.js';
import { agentApproveSchema } from '../validators/chat.validator.js';

const MAX_MESSAGES = 100;
const MAX_MESSAGE_LENGTH = 15000;
const MAX_TOTAL_LENGTH = 100000;

function validateChatMessagesPayload(messages) {
  if (!messages || !Array.isArray(messages)) {
    return 'Invalid request: "messages" must be an array.';
  }
  if (messages.length === 0) {
    return 'Invalid request: "messages" array cannot be empty.';
  }
  if (messages.length > MAX_MESSAGES) {
    return `Too many messages. Maximum permitted is ${MAX_MESSAGES} messages per request.`;
  }

  let totalLength = 0;
  const validRoles = ['user', 'model', 'assistant'];

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (!msg || typeof msg !== 'object') {
      return `Message at index ${i} is not a valid object.`;
    }
    const contentStr = typeof msg.content === 'string' ? msg.content : '';
    const hasAttachments =
      (Array.isArray(msg.attachmentIds) && msg.attachmentIds.length > 0) ||
      (Array.isArray(msg.attachments) && msg.attachments.length > 0);

    if (typeof msg.content !== 'string' || (contentStr.trim() === '' && !hasAttachments)) {
      return `Message at index ${i} has empty content and no attachments.`;
    }
    if (contentStr.length > MAX_MESSAGE_LENGTH) {
      return `Message at index ${i} exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters.`;
    }
    if (Array.isArray(msg.attachmentIds) && msg.attachmentIds.length > 6) {
      return `Message at index ${i} exceeds maximum of 6 attachments.`;
    }
    if (!msg.role || !validRoles.includes(msg.role)) {
      return `Message at index ${i} has invalid role "${msg.role}". Allowed roles: ${validRoles.join(', ')}.`;
    }
    totalLength += contentStr.length;
  }

  if (totalLength > MAX_TOTAL_LENGTH) {
    return `Conversation exceeds total payload size limit of ${MAX_TOTAL_LENGTH} characters.`;
  }

  return null;
}

function mapProviderErrorStatus(errorMsg) {
  const lower = errorMsg.toLowerCase();
  const isVisionUnsupported =
    lower.includes('does not support image analysis') ||
    lower.includes('select a vision-capable model');
  const isNotRunning =
    lower.includes('cannot connect to your local ollama') ||
    lower.includes('ollama is not running') ||
    lower.includes('offline') ||
    lower.includes('high demand') ||
    lower.includes('unable to connect') ||
    errorMsg.includes('503');
  const isTimeout = lower.includes('timed out') || lower.includes('timeout');
  const isRateLimit = lower.includes('rate limit') || lower.includes('quota');
  const isNotFound = lower.includes('not found') || lower.includes('unavailable');
  const isKeyError =
    lower.includes('invalid gemini api key') ||
    lower.includes('invalid groq api key') ||
    lower.includes('is not configured') ||
    lower.includes('permission denied');

  if (isVisionUnsupported) return 400;
  if (isKeyError) return 401;
  if (isRateLimit) return 429;
  if (isTimeout) return 504;
  if (isNotRunning) return 503;
  if (isNotFound) return 404;
  return 500;
}

export async function listModels(_req, res, next) {
  try {
    const models = await getAvailableModelsStatus();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({ models });
  } catch (err) {
    return next(err);
  }
}

export async function getWorkspace(_req, res, next) {
  try {
    const ctx = await collectProjectContext();
    const registry = createDefaultToolRegistry();
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      workspaceName: ctx.workspaceName,
      packageName: ctx.packageName,
      gitBranch: ctx.gitBranch,
      gitStatusSummary: ctx.gitStatusSummary,
      treeSnapshot: ctx.treeSnapshot,
      tools: registry.listToolNames(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function streamChat(req, res) {
  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', onResponseClose);

  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return res.status(400).json({ error: 'Invalid Content-Type. Expected application/json.' });
    }

    const body = stripUnsafeMongoKeys(req.body || {});
    const {
      messages,
      model,
      provider,
      systemInstruction,
      conversationId,
      codebaseProjectId,
      selectedFilePath = null,
      saveMessages = true,
      createConversationIfMissing = false,
    } = body;

    let validatedTarget;
    try {
      validatedTarget = validateProviderAndModel(provider, model);
    } catch (validationErr) {
      const msg =
        validationErr instanceof Error ? validationErr.message : 'Invalid provider or model.';
      return res.status(400).json({ error: msg });
    }

    const msgErr = validateChatMessagesPayload(messages);
    if (msgErr) {
      return res.status(400).json({ error: msgErr });
    }

    let resolvedConversationId = null;
    let resolvedConversationUserId = req.auth.user.id;
    let currentConversationTitle = 'New Chat';
    let targetCodebaseProjectId =
      codebaseProjectId !== undefined
        ? codebaseProjectId
          ? String(codebaseProjectId).trim()
          : null
        : undefined;

    if (conversationId) {
      const ownership = await validateConversationOwnership(
        conversationId,
        req.auth.user.id,
        req.auth.user.role === 'admin'
      );
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }
      if (!isConversationUnlocked(req, ownership.conversation)) {
        return res.status(423).json({
          error: 'Conversation is locked. Unlock it before sending messages.',
          code: 'CONVERSATION_LOCKED',
          locked: true,
        });
      }
      resolvedConversationId = String(ownership.conversation._id);
      resolvedConversationUserId = String(ownership.conversation.userId);
      currentConversationTitle = ownership.conversation.title;
      if (targetCodebaseProjectId === undefined) {
        targetCodebaseProjectId = ownership.conversation.codebaseProjectId
          ? String(ownership.conversation.codebaseProjectId)
          : null;
      }
    }

    await connectDB();

    let activeCodebaseProject = null;
    let codebaseRetrieval = null;
    let effectiveSystemInstruction = systemInstruction;

    if (targetCodebaseProjectId) {
      if (!mongoose.Types.ObjectId.isValid(targetCodebaseProjectId)) {
        return res.status(400).json({ error: 'Invalid codebase project ID.' });
      }
      const rawProject = await CodebaseProject.findById(targetCodebaseProjectId).lean();
      if (!rawProject) {
        return res.status(404).json({ error: 'Selected codebase project not found.' });
      }
      if (
        String(rawProject.userId) !== String(req.auth.user.id) &&
        req.auth.user.role !== 'admin'
      ) {
        return res.status(403).json({ error: 'You do not have access to this codebase project.' });
      }
      const cbProject = await reconcileStaleCodebaseProject(rawProject);
      const storedChunksCount = await CodebaseChunk.countDocuments({
        projectId: cbProject._id,
        userId: cbProject.userId,
      });
      if (!isProjectStatusCompleted(cbProject.status)) {
        if (isProjectStatusActive(cbProject.status)) {
          return res.status(409).json({
            error: 'Your project is still being indexed. Please wait until indexing is complete.',
          });
        }
        if (storedChunksCount === 0) {
          return res.status(409).json({
            error:
              cbProject.indexingError ||
              'Project indexing has not completed yet. Please retry indexing first.',
          });
        }
      }
      activeCodebaseProject = cbProject;
      const latestUserMessage =
        [...messages].reverse().find((m) => m.role === 'user') || messages[messages.length - 1];
      codebaseRetrieval = await retrieveCodebaseContext({
        project: cbProject,
        query: latestUserMessage?.content || '',
        selectedFilePath: typeof selectedFilePath === 'string' ? selectedFilePath : null,
        limit: 10,
      });
      const groundedPrompt = buildCodebaseSystemInstruction({
        project: cbProject,
        retrieval: codebaseRetrieval,
        selectedFilePath: typeof selectedFilePath === 'string' ? selectedFilePath : null,
      });
      effectiveSystemInstruction =
        typeof systemInstruction === 'string' && systemInstruction.trim()
          ? `${groundedPrompt}\n\nAdditional Context:\n${systemInstruction.trim()}`
          : groundedPrompt;
    }

    const capabilities = await getEffectiveModelCapabilities(
      validatedTarget.provider,
      validatedTarget.model
    );
    const resolvedMessages = await resolveMessagesWithAttachments({
      userId: resolvedConversationUserId,
      conversationId: resolvedConversationId,
      messages,
      includeImages: capabilities.supportsImages,
    });

    const latestResolved = resolvedMessages[resolvedMessages.length - 1];
    const latestHasImage = Boolean(
      latestResolved?.attachmentSummaries?.some((att) => att.kind === 'image')
    );

    if (latestHasImage && !capabilities.supportsImages) {
      return res.status(400).json({
        error: 'This model does not support image analysis. Please select a vision-capable model.',
      });
    }

    const providerResult = await executeProviderStream({
      provider: validatedTarget.provider,
      model: validatedTarget.model,
      messages: resolvedMessages,
      systemInstruction: effectiveSystemInstruction,
      signal: abortController.signal,
    });

    const iterator = providerResult.stream[Symbol.asyncIterator]();
    let firstChunk = null;
    try {
      firstChunk = await iterator.next();
    } catch (firstChunkErr) {
      try {
        await iterator.return?.();
      } catch {
        // Safe cleanup
      }
      throw firstChunkErr;
    }

    if (
      !firstChunk ||
      (firstChunk.done && !firstChunk.value) ||
      (!firstChunk.value && !firstChunk.done && abortController.signal.aborted)
    ) {
      if (firstChunk?.done && !firstChunk.value) {
        try {
          await iterator.return?.();
        } catch {
          // Safe cleanup
        }
        throw new Error(
          `AI provider (${validatedTarget.provider}) returned an empty response. Please try again.`
        );
      }
    }

    let createdNewConversation = false;
    let savedUserMessageId = null;
    let userMessageCreatedAtMs = Date.now();
    const savedAttachmentIds = (latestResolved?.attachmentSummaries || [])
      .map((a) => a.attachmentId)
      .filter(Boolean);

    if (!resolvedConversationId && createConversationIfMissing) {
      const firstUserMessage = messages.find((m) => m.role === 'user');
      const fallbackTitle = firstUserMessage?.content?.trim()
        ? firstUserMessage.content
        : latestResolved?.attachmentSummaries?.[0]?.name || 'New Chat';
      const title = deriveConversationTitle(fallbackTitle);
      const created = await Conversation.create({
        userId: req.auth.user.id,
        title,
        provider: validatedTarget.provider,
        selectedModel: validatedTarget.model,
        chatMode: 'ask',
        isArchived: false,
        codebaseProjectId: activeCodebaseProject ? activeCodebaseProject._id : null,
        contextType: activeCodebaseProject ? 'codebase' : 'general',
        lastMessageAt: new Date(userMessageCreatedAtMs),
      });
      resolvedConversationId = String(created._id);
      resolvedConversationUserId = String(created.userId);
      currentConversationTitle = created.title;
      createdNewConversation = true;
    }

    const latestMessage = messages[messages.length - 1];

    if (resolvedConversationId && saveMessages && latestMessage.role === 'user') {
      userMessageCreatedAtMs = Date.now();
      const now = new Date(userMessageCreatedAtMs);
      const storedContent =
        latestMessage.content?.trim() ||
        (latestHasImage ? 'Please analyze the attached image(s).' : 'Please analyze the attached file(s).');

      const userMsgDoc = await Message.create({
        conversationId: resolvedConversationId,
        userId: resolvedConversationUserId,
        role: 'user',
        content: storedContent,
        mode: 'ask',
        attachments:
          latestResolved?.attachmentSummaries?.length > 0
            ? latestResolved.attachmentSummaries
            : undefined,
        createdAt: now,
      });
      savedUserMessageId = String(userMsgDoc._id);

      if (savedAttachmentIds.length > 0) {
        await Attachment.updateMany(
          { _id: { $in: savedAttachmentIds }, userId: resolvedConversationUserId },
          { $set: { conversationId: resolvedConversationId, messageId: userMsgDoc._id } }
        );
      }

      const convUpdates = {
        provider: validatedTarget.provider,
        selectedModel: validatedTarget.model,
        chatMode: 'ask',
        lastMessageAt: now,
      };
      if (codebaseProjectId !== undefined) {
        convUpdates.codebaseProjectId = activeCodebaseProject ? activeCodebaseProject._id : null;
        convUpdates.contextType = activeCodebaseProject ? 'codebase' : 'general';
      } else if (activeCodebaseProject) {
        convUpdates.contextType = 'codebase';
      }
      if (currentConversationTitle === 'New Chat') {
        const titleSeed =
          latestMessage.content?.trim() ||
          latestResolved?.attachmentSummaries?.[0]?.name ||
          'New Chat';
        convUpdates.title = deriveConversationTitle(titleSeed);
      }
      await Conversation.updateOne({ _id: resolvedConversationId }, { $set: convUpdates });
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-AI-Provider', validatedTarget.provider);
    res.setHeader('X-AI-Model', validatedTarget.model);
    if (resolvedConversationId) res.setHeader('X-Conversation-Id', resolvedConversationId);
    if (savedUserMessageId) res.setHeader('X-User-Message-Id', savedUserMessageId);
    if (activeCodebaseProject && codebaseRetrieval) {
      res.setHeader('X-Codebase-Project-Id', String(activeCodebaseProject._id));
      res.setHeader('X-Codebase-Search-Mode', codebaseRetrieval.searchMethodUsed);
      try {
        const compactCitations = (codebaseRetrieval.citations || []).slice(0, 8).map((c) => ({
          filePath: c.filePath,
          startLine: c.startLine,
          endLine: c.endLine,
        }));
        const encoded = encodeURIComponent(JSON.stringify(compactCitations));
        if (encoded.length <= 3500) {
          res.setHeader('X-Codebase-Citations', encoded);
        }
      } catch {
        // Ignore header serialization issues
      }
    }
    res.flushHeaders?.();

    let hadStreamError = false;
    let accumulatedAssistantText = '';

    try {
      if (firstChunk && !firstChunk.done && firstChunk.value && !abortController.signal.aborted) {
        accumulatedAssistantText += firstChunk.value;
        res.write(firstChunk.value);
      }

      if (firstChunk && !firstChunk.done) {
        while (!abortController.signal.aborted && !res.writableEnded) {
          const nextChunk = await iterator.next();
          if (nextChunk.done || abortController.signal.aborted || res.writableEnded) break;
          if (nextChunk.value) {
            accumulatedAssistantText += nextChunk.value;
            res.write(nextChunk.value);
          }
        }
      }
    } catch (streamErr) {
      hadStreamError = true;
      if (!abortController.signal.aborted && !res.writableEnded) {
        const errMsg = streamErr instanceof Error ? streamErr.message : 'Stream interrupted.';
        console.warn(`AI stream interrupted (${validatedTarget.provider}):`, errMsg);
        res.write(`\n\n[Stream interrupted: ${errMsg}]`);
      }
    } finally {
      try {
        await iterator.return?.();
      } catch {
        // Safe cleanup
      }

      const trimmedAssistantText = accumulatedAssistantText.trim();
      const shouldPersistAssistant =
        resolvedConversationId &&
        saveMessages &&
        trimmedAssistantText.length > 0 &&
        (!hadStreamError || (abortController.signal.aborted && trimmedAssistantText.length >= 20));

      if (shouldPersistAssistant) {
        try {
          await connectDB();
          const assistantCreatedAt = new Date(
            Math.max(Date.now(), userMessageCreatedAtMs + 1)
          );
          await Message.create({
            conversationId: resolvedConversationId,
            userId: resolvedConversationUserId,
            role: 'assistant',
            content: accumulatedAssistantText,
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
                lastMessageAt: assistantCreatedAt,
                ...(activeCodebaseProject
                  ? { contextType: 'codebase', codebaseProjectId: activeCodebaseProject._id }
                  : {}),
              },
            }
          );
        } catch (dbErr) {
          console.error(
            '[Chat Persistence] Failed to save assistant message:',
            dbErr instanceof Error ? dbErr.message : 'Unknown error'
          );
        }
      } else if (saveMessages && (savedUserMessageId || createdNewConversation)) {
        try {
          await connectDB();
          if (savedAttachmentIds.length > 0) {
            await Attachment.updateMany(
              { _id: { $in: savedAttachmentIds }, userId: resolvedConversationUserId },
              { $set: { conversationId: null, messageId: null } }
            );
          }
          if (savedUserMessageId) {
            await Message.deleteOne({ _id: savedUserMessageId });
          }
          if (createdNewConversation && resolvedConversationId) {
            await Conversation.deleteOne({ _id: resolvedConversationId });
          }
        } catch (rollbackErr) {
          console.error(
            '[Chat Persistence] Failed to roll back empty turn:',
            rollbackErr instanceof Error ? rollbackErr.message : 'Unknown error'
          );
        }
      }

      if (!res.writableEnded) {
        res.end();
      }
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'An unexpected error occurred.';
    console.warn('API /api/chat handled error:', errorMsg);
    if (!res.headersSent) {
      return res.status(mapProviderErrorStatus(errorMsg)).json({ error: errorMsg });
    }
    if (!res.writableEnded) {
      res.end();
    }
  } finally {
    res.off('close', onResponseClose);
  }
}

export async function streamAgent(req, res) {
  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  };
  res.on('close', onResponseClose);

  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return res.status(400).json({ error: 'Invalid Content-Type. Expected application/json.' });
    }

    const body = stripUnsafeMongoKeys(req.body || {});
    const {
      messages,
      provider,
      model,
      conversationId,
      saveMessages = true,
      createConversationIfMissing = false,
    } = body;

    let validatedTarget;
    try {
      validatedTarget = validateProviderAndModel(provider, model);
    } catch (validationErr) {
      const msg =
        validationErr instanceof Error ? validationErr.message : 'Invalid provider or model.';
      return res.status(400).json({ error: msg });
    }

    const msgErr = validateChatMessagesPayload(messages);
    if (msgErr) {
      return res.status(400).json({ error: msgErr });
    }

    let resolvedConversationId;
    let resolvedConversationUserId = req.auth.user.id;
    let currentConversationTitle = 'New Chat';

    if (conversationId) {
      const ownership = await validateConversationOwnership(
        conversationId,
        req.auth.user.id,
        req.auth.user.role === 'admin'
      );
      if (!ownership.ok) {
        return res.status(ownership.status).json({ error: ownership.error });
      }
      if (!isConversationUnlocked(req, ownership.conversation)) {
        return res.status(423).json({
          error: 'Conversation is locked. Unlock it before sending messages.',
          code: 'CONVERSATION_LOCKED',
          locked: true,
        });
      }
      resolvedConversationId = String(ownership.conversation._id);
      resolvedConversationUserId = String(ownership.conversation.userId);
      currentConversationTitle = ownership.conversation.title;
    }

    await connectDB();

    const capabilities = await getEffectiveModelCapabilities(
      validatedTarget.provider,
      validatedTarget.model
    );
    const resolvedMessages = await resolveMessagesWithAttachments({
      userId: resolvedConversationUserId,
      conversationId: resolvedConversationId || null,
      messages,
      includeImages: capabilities.supportsImages,
    });

    const latestResolved = resolvedMessages[resolvedMessages.length - 1];
    const latestHasImage = Boolean(
      latestResolved?.attachmentSummaries?.some((att) => att.kind === 'image')
    );

    if (latestHasImage && !capabilities.supportsImages) {
      return res.status(400).json({
        error: 'This model does not support image analysis. Please select a vision-capable model.',
      });
    }

    if (!resolvedConversationId && createConversationIfMissing) {
      const firstUserMessage = messages.find((m) => m.role === 'user');
      const fallbackTitle = firstUserMessage?.content?.trim()
        ? firstUserMessage.content
        : latestResolved?.attachmentSummaries?.[0]?.name || 'New Chat';
      const title = deriveConversationTitle(fallbackTitle);
      const created = await Conversation.create({
        userId: req.auth.user.id,
        title,
        provider: validatedTarget.provider,
        selectedModel: validatedTarget.model,
        chatMode: 'agent',
        isArchived: false,
        lastMessageAt: new Date(),
      });
      resolvedConversationId = String(created._id);
      currentConversationTitle = created.title;
    }

    const latestMessage = messages[messages.length - 1];
    if (resolvedConversationId && saveMessages && latestMessage.role === 'user') {
      const now = new Date();
      const storedContent =
        latestMessage.content?.trim() ||
        (latestHasImage ? 'Please analyze the attached image(s).' : 'Please analyze the attached file(s).');

      const userMsgDoc = await Message.create({
        conversationId: resolvedConversationId,
        userId: resolvedConversationUserId,
        role: 'user',
        content: storedContent,
        mode: 'agent',
        attachments:
          latestResolved?.attachmentSummaries?.length > 0
            ? latestResolved.attachmentSummaries
            : undefined,
        createdAt: now,
      });

      const savedAttachmentIds = (latestResolved?.attachmentSummaries || [])
        .map((a) => a.attachmentId)
        .filter(Boolean);
      if (savedAttachmentIds.length > 0) {
        await Attachment.updateMany(
          { _id: { $in: savedAttachmentIds }, userId: resolvedConversationUserId },
          { $set: { conversationId: resolvedConversationId, messageId: userMsgDoc._id } }
        );
      }

      const convUpdates = {
        provider: validatedTarget.provider,
        selectedModel: validatedTarget.model,
        chatMode: 'agent',
        lastMessageAt: now,
      };
      if (currentConversationTitle === 'New Chat') {
        const titleSeed =
          latestMessage.content?.trim() ||
          latestResolved?.attachmentSummaries?.[0]?.name ||
          'New Chat';
        convUpdates.title = deriveConversationTitle(titleSeed);
      }
      await Conversation.updateOne({ _id: resolvedConversationId }, { $set: convUpdates });
    }

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-AI-Provider', validatedTarget.provider);
    res.setHeader('X-AI-Model', validatedTarget.model);
    if (resolvedConversationId) res.setHeader('X-Conversation-Id', resolvedConversationId);
    res.flushHeaders?.();

    let runId = '';
    let planSteps = [];
    const toolCalls = [];
    let finalText = '';
    let didCompleteCleanly = false;
    let hadError = false;

    const emit = (event) => {
      if (event.type === 'run_started') runId = event.runId;
      else if (event.type === 'plan') planSteps = event.steps;
      else if (event.type === 'tool_call') {
        toolCalls.push({
          callId: event.callId,
          name: event.name,
          args: event.args,
          requiresApproval: event.requiresApproval,
          status: event.requiresApproval ? 'awaiting_approval' : 'running',
          summary: event.summary,
        });
      } else if (event.type === 'tool_result') {
        const idx = toolCalls.findIndex((t) => t.callId === event.callId);
        if (idx !== -1) {
          toolCalls[idx] = {
            ...toolCalls[idx],
            status: event.status,
            output: event.output,
            durationMs: event.durationMs,
          };
        }
      } else if (event.type === 'text_delta') {
        finalText += event.delta;
      } else if (event.type === 'done') {
        didCompleteCleanly = true;
        if (event.finalText) finalText = event.finalText;
      } else if (event.type === 'error') {
        hadError = true;
      }

      if (!abortController.signal.aborted && !res.writableEnded) {
        res.write(`${JSON.stringify(event)}\n`);
      }
    };

    try {
      await startAgentRun({
        userId: req.auth.user.id,
        conversationId: resolvedConversationId,
        provider: validatedTarget.provider,
        model: validatedTarget.model,
        history: resolvedMessages,
        emit,
        signal: abortController.signal,
      });

      if (
        resolvedConversationId &&
        saveMessages &&
        didCompleteCleanly &&
        !hadError &&
        finalText.trim().length > 0
      ) {
        await connectDB();
        const now = new Date();
        await Message.create({
          conversationId: resolvedConversationId,
          userId: resolvedConversationUserId,
          role: 'assistant',
          content: finalText,
          provider: validatedTarget.provider,
          model: validatedTarget.model,
          mode: 'agent',
          agentData: {
            runId,
            phase: 'complete',
            planSteps,
            toolCalls,
            pendingApproval: null,
          },
          createdAt: now,
        });
        await Conversation.updateOne({ _id: resolvedConversationId }, { $set: { lastMessageAt: now } });
      }
    } catch (err) {
      hadError = true;
      const errMsg = err instanceof Error ? err.message : 'Agent execution error.';
      console.warn('API /api/agent handled error:', errMsg);
      emit({ type: 'error', message: errMsg });
    } finally {
      if (!res.writableEnded) res.end();
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unexpected agent route error.';
    if (!res.headersSent) {
      return res.status(500).json({ error: errorMsg });
    }
    if (!res.writableEnded) res.end();
  } finally {
    res.off('close', onResponseClose);
  }
}

export async function approveAgent(req, res) {
  const abortController = new AbortController();
  const onResponseClose = () => {
    if (!res.writableEnded) abortController.abort();
  };
  res.on('close', onResponseClose);

  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('application/json')) {
      return res.status(400).json({ error: 'Invalid Content-Type. Expected application/json.' });
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = agentApproveSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Required fields: runId, approvalId, and decision ("approve" | "reject").',
      });
    }

    const { runId, approvalId, decision, note } = parsed.data;
    const existingRun = loadPausedAgentRun(runId);
    if (!existingRun) {
      return res.status(404).json({
        error: `Agent run "${runId}" was not found or already finished.`,
      });
    }

    if (
      existingRun.userId &&
      existingRun.userId !== req.auth.user.id &&
      req.auth.user.role !== 'admin'
    ) {
      return res.status(403).json({
        error: 'Forbidden: you do not have permission to approve or reject this agent run.',
      });
    }

    res.status(200);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let planSteps = [...existingRun.planSteps];
    const toolCalls = [...existingRun.toolCalls];
    let finalText = existingRun.accumulatedText || '';
    let didCompleteCleanly = false;
    let hadError = false;

    const emit = (event) => {
      if (event.type === 'plan') planSteps = event.steps;
      else if (event.type === 'tool_call') {
        toolCalls.push({
          callId: event.callId,
          name: event.name,
          args: event.args,
          requiresApproval: event.requiresApproval,
          status: event.requiresApproval ? 'awaiting_approval' : 'running',
          summary: event.summary,
        });
      } else if (event.type === 'tool_result') {
        const idx = toolCalls.findIndex((t) => t.callId === event.callId);
        if (idx !== -1) {
          toolCalls[idx] = {
            ...toolCalls[idx],
            status: event.status,
            output: event.output,
            durationMs: event.durationMs,
          };
        }
      } else if (event.type === 'text_delta') {
        finalText += event.delta;
      } else if (event.type === 'done') {
        didCompleteCleanly = true;
        if (event.finalText) finalText = event.finalText;
      } else if (event.type === 'error') {
        hadError = true;
      }

      if (!abortController.signal.aborted && !res.writableEnded) {
        res.write(`${JSON.stringify(event)}\n`);
      }
    };

    try {
      await resumeAgentRunAfterApproval({
        runId,
        approvalId,
        decision,
        note,
        emit,
        signal: abortController.signal,
      });

      if (
        existingRun.conversationId &&
        didCompleteCleanly &&
        !hadError &&
        finalText.trim().length > 0
      ) {
        await connectDB();
        const now = new Date();
        await Message.create({
          conversationId: existingRun.conversationId,
          userId: existingRun.userId || req.auth.user.id,
          role: 'assistant',
          content: finalText,
          provider: existingRun.provider,
          model: existingRun.model,
          mode: 'agent',
          agentData: {
            runId: existingRun.runId,
            phase: 'complete',
            planSteps,
            toolCalls,
            pendingApproval: null,
          },
          createdAt: now,
        });
        await Conversation.updateOne(
          { _id: existingRun.conversationId },
          { $set: { lastMessageAt: now } }
        );
      }
    } catch (err) {
      hadError = true;
      const errMsg = err instanceof Error ? err.message : 'Approval resume failed.';
      console.warn('API /api/agent/approve handled error:', errMsg);
      emit({ type: 'error', message: errMsg });
    } finally {
      if (!res.writableEnded) res.end();
    }
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'Unexpected approval route error.';
    if (!res.headersSent) {
      return res.status(500).json({ error: errorMsg });
    }
    if (!res.writableEnded) res.end();
  } finally {
    res.off('close', onResponseClose);
  }
}
