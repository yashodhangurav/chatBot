import mongoose from 'mongoose';
import { connectDB } from '../config/database.js';
import {
  Attachment,
  CodebaseProject,
  Conversation,
  Message,
  Project,
} from '../models/index.js';
import { validateConversationOwnership } from '../middleware/auth.middleware.js';
import { validateProviderAndModel } from '../services/ai/models.service.js';
import {
  deleteStoredAttachmentFiles,
  readAttachmentBuffer,
} from '../services/attachments/attachmentStorage.service.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { escapeRegex, sanitizePlainText, stripUnsafeMongoKeys } from '../utils/sanitize.js';
import {
  deriveConversationTitle,
  serializeConversationSummary,
  serializeMessage,
} from '../utils/serializers.js';
import {
  addUnlockedConversationToCookie,
  clearUnlockCookie,
  generateSecureToken,
  getUnlockedConversationIds,
  isConversationUnlocked,
  removeUnlockedConversationFromCookie,
} from '../utils/tokens.js';
import {
  createConversationSchema,
  createMessageSchema,
  lockConversationSchema,
  unlockConversationSchema,
  updateConversationSchema,
} from '../validators/conversation.validator.js';

function encodePinnedCursor(doc) {
  const pinnedFlag = doc.isPinned ? '1' : '0';
  const iso = new Date(doc.updatedAt).toISOString();
  return `${pinnedFlag}|${iso}`;
}

function parsePinnedCursor(rawCursor) {
  const str = String(rawCursor || '').trim();
  if (!str) return null;

  const pipeIdx = str.indexOf('|');
  if (pipeIdx > 0) {
    const pinnedFlag = str.slice(0, pipeIdx);
    const iso = str.slice(pipeIdx + 1);
    const date = new Date(iso);
    if ((pinnedFlag === '1' || pinnedFlag === '0') && !Number.isNaN(date.getTime())) {
      return { hasPinPrefix: true, isPinned: pinnedFlag === '1', date };
    }
  }

  const fallbackDate = new Date(str);
  if (!Number.isNaN(fallbackDate.getTime())) {
    return { hasPinPrefix: false, isPinned: false, date: fallbackDate };
  }
  return null;
}

async function resolveProjectName(projectId) {
  if (!projectId) return null;
  const project = await Project.findById(projectId).select('name').lean();
  return project?.name || null;
}

async function resolveCodebaseProjectName(codebaseProjectId) {
  if (!codebaseProjectId) return null;
  const project = await CodebaseProject.findById(codebaseProjectId).select('projectName').lean();
  return project?.projectName || null;
}

function sendLockedResponse(res, conversation, message = 'Conversation is locked. Enter passcode to unlock.') {
  return res.status(423).json({
    error: message,
    code: 'CONVERSATION_LOCKED',
    locked: true,
    conversation: conversation ? serializeConversationSummary(conversation, { unlocked: false }) : undefined,
  });
}

export async function listConversations(req, res, next) {
  try {
    await connectDB();

    const rawSearch = sanitizePlainText(String(req.query.search || ''), 120);
    const archivedParam = String(req.query.archived || 'false').toLowerCase();
    const projectIdParam = String(req.query.projectId || '').trim();
    const codebaseProjectIdParam = String(req.query.codebaseProjectId || '').trim();
    const limitParam = Number(req.query.limit || '25');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 50) : 25;
    const cursorParam = req.query.cursor;

    const query = { userId: req.auth.user.id };
    if (archivedParam === 'true') query.isArchived = true;
    else if (archivedParam === 'false') query.isArchived = false;

    if (projectIdParam) {
      if (projectIdParam === 'none') {
        query.projectId = null;
      } else if (mongoose.Types.ObjectId.isValid(projectIdParam)) {
        query.projectId = projectIdParam;
      }
    }

    if (codebaseProjectIdParam) {
      if (codebaseProjectIdParam === 'none') {
        query.codebaseProjectId = null;
      } else if (mongoose.Types.ObjectId.isValid(codebaseProjectIdParam)) {
        query.codebaseProjectId = codebaseProjectIdParam;
      }
    }

    if (rawSearch) {
      query.title = { $regex: escapeRegex(rawSearch), $options: 'i' };
    }

    const parsedCursor = parsePinnedCursor(cursorParam);
    if (parsedCursor) {
      if (!parsedCursor.hasPinPrefix) {
        query.updatedAt = { $lt: parsedCursor.date };
      } else if (parsedCursor.isPinned) {
        query.$or = [
          { isPinned: true, updatedAt: { $lt: parsedCursor.date } },
          { isPinned: { $ne: true } },
        ];
      } else {
        query.isPinned = { $ne: true };
        query.updatedAt = { $lt: parsedCursor.date };
      }
    }

    const docs = await Conversation.find(query)
      .populate('projectId', 'name')
      .populate('codebaseProjectId', 'projectName')
      .sort({ isPinned: -1, updatedAt: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = docs.length > limit;
    const slice = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor =
      hasMore && slice.length > 0 ? encodePinnedCursor(slice[slice.length - 1]) : null;

    const unlockedIds = getUnlockedConversationIds(req, req.auth.user.id);

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      conversations: slice.map((doc) =>
        serializeConversationSummary(doc, { unlocked: unlockedIds.has(String(doc._id)) })
      ),
      pagination: { hasMore, nextCursor },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createConversation(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = createConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid conversation payload.',
      });
    }

    const prefs = req.auth.user.preferences;
    let target;
    try {
      target = validateProviderAndModel(
        parsed.data.provider ?? prefs.preferredProvider,
        parsed.data.model ?? (parsed.data.provider ? undefined : prefs.preferredModel)
      );
    } catch (validationErr) {
      return res.status(400).json({
        error: validationErr instanceof Error ? validationErr.message : 'Invalid model.',
      });
    }

    await connectDB();

    let projectId = null;
    let projectName = null;
    if (parsed.data.projectId) {
      if (!mongoose.Types.ObjectId.isValid(parsed.data.projectId)) {
        return res.status(400).json({ error: 'Invalid project ID.' });
      }
      const projectDoc = await Project.findOne({
        _id: parsed.data.projectId,
        userId: req.auth.user.id,
      })
        .select('name')
        .lean();
      if (!projectDoc) {
        return res.status(404).json({ error: 'Project not found.' });
      }
      projectId = projectDoc._id;
      projectName = projectDoc.name;
    }

    let codebaseProjectId = null;
    let codebaseProjectName = null;
    if (parsed.data.codebaseProjectId) {
      if (!mongoose.Types.ObjectId.isValid(parsed.data.codebaseProjectId)) {
        return res.status(400).json({ error: 'Invalid codebase project ID.' });
      }
      const codebaseDoc = await CodebaseProject.findById(parsed.data.codebaseProjectId)
        .select('userId projectName')
        .lean();
      if (!codebaseDoc) {
        return res.status(404).json({ error: 'Codebase project not found.' });
      }
      if (String(codebaseDoc.userId) !== String(req.auth.user.id)) {
        return res.status(403).json({ error: 'You do not have access to this codebase project.' });
      }
      codebaseProjectId = codebaseDoc._id;
      codebaseProjectName = codebaseDoc.projectName;
    }

    const title = sanitizePlainText(parsed.data.title || 'New Chat', 200) || 'New Chat';
    const created = await Conversation.create({
      userId: req.auth.user.id,
      title,
      provider: target.provider,
      selectedModel: target.model,
      chatMode: parsed.data.chatMode ?? prefs.preferredChatMode ?? 'ask',
      isArchived: false,
      projectId,
      codebaseProjectId,
      contextType: codebaseProjectId ? 'codebase' : 'general',
      lastMessageAt: new Date(),
    });

    return res.status(201).json({
      conversation: serializeConversationSummary(created.toObject(), {
        unlocked: true,
        projectName,
        codebaseProjectName,
      }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function clearAllConversations(req, res, next) {
  try {
    await connectDB();
    const userId = req.auth.user.id;
    await Promise.all([
      deleteStoredAttachmentFiles({ userId }),
      Message.deleteMany({ userId }),
      Conversation.deleteMany({ userId }),
    ]);
    clearUnlockCookie(res, req);
    return res.status(200).json({ success: true });
  } catch (err) {
    return next(err);
  }
}

export async function getConversationById(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    await connectDB();
    const [projectName, codebaseProjectName] = await Promise.all([
      resolveProjectName(ownership.conversation.projectId),
      resolveCodebaseProjectName(ownership.conversation.codebaseProjectId),
    ]);

    if (!isConversationUnlocked(req, ownership.conversation)) {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      return res.status(423).json({
        error: 'Conversation is locked. Enter passcode to unlock.',
        code: 'CONVERSATION_LOCKED',
        locked: true,
        conversation: serializeConversationSummary(ownership.conversation, {
          unlocked: false,
          projectName,
          codebaseProjectName,
          codebaseProjectNameResolved: true,
        }),
      });
    }

    const limitParam = Number(req.query.limit || '50');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 50;

    const recentDocs = await Message.find({ conversationId: id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = recentDocs.length > limit;
    const bounded = hasMore ? recentDocs.slice(0, limit) : recentDocs;
    const chronological = [...bounded].reverse();
    const oldestCursor =
      hasMore && chronological.length > 0 ? new Date(chronological[0].createdAt).toISOString() : null;

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      conversation: serializeConversationSummary(ownership.conversation, {
        unlocked: true,
        projectName,
        codebaseProjectName,
        codebaseProjectNameResolved: true,
      }),
      messages: chronological.map(serializeMessage),
      pagination: { hasMore, nextCursor: oldestCursor },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(
        res,
        ownership.conversation,
        'Conversation is locked. Unlock it before modifying.'
      );
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = updateConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid update payload.',
      });
    }

    await connectDB();

    const updates = {};
    if (parsed.data.title !== undefined) {
      const cleanTitle = sanitizePlainText(parsed.data.title, 200);
      if (!cleanTitle) return res.status(400).json({ error: 'Title cannot be empty.' });
      updates.title = cleanTitle;
    }
    if (parsed.data.isArchived !== undefined) {
      updates.isArchived = parsed.data.isArchived;
    }
    if (parsed.data.isPinned !== undefined) {
      updates.isPinned = parsed.data.isPinned;
      updates.pinnedAt = parsed.data.isPinned ? new Date() : null;
    }
    if (parsed.data.projectId !== undefined) {
      if (parsed.data.projectId === null) {
        updates.projectId = null;
      } else {
        if (!mongoose.Types.ObjectId.isValid(parsed.data.projectId)) {
          return res.status(400).json({ error: 'Invalid project ID.' });
        }
        const projectDoc = await Project.findOne({
          _id: parsed.data.projectId,
          userId: ownership.conversation.userId,
        })
          .select('_id name')
          .lean();
        if (!projectDoc) {
          return res.status(404).json({ error: 'Target project not found.' });
        }
        updates.projectId = projectDoc._id;
      }
    }
    if (parsed.data.codebaseProjectId !== undefined) {
      if (parsed.data.codebaseProjectId === null) {
        updates.codebaseProjectId = null;
        updates.contextType = 'general';
      } else {
        if (!mongoose.Types.ObjectId.isValid(parsed.data.codebaseProjectId)) {
          return res.status(400).json({ error: 'Invalid codebase project ID.' });
        }
        const cbDoc = await CodebaseProject.findById(parsed.data.codebaseProjectId)
          .select('_id userId projectName')
          .lean();
        if (!cbDoc) {
          return res.status(404).json({ error: 'Target codebase project not found.' });
        }
        if (String(cbDoc.userId) !== String(ownership.conversation.userId)) {
          return res.status(403).json({ error: 'You do not have access to this codebase project.' });
        }
        updates.codebaseProjectId = cbDoc._id;
        updates.contextType = 'codebase';
      }
    }
    if (parsed.data.chatMode !== undefined) updates.chatMode = parsed.data.chatMode;

    if (parsed.data.provider !== undefined || parsed.data.model !== undefined) {
      try {
        const target = validateProviderAndModel(
          parsed.data.provider ?? ownership.conversation.provider,
          parsed.data.model
        );
        updates.provider = target.provider;
        updates.selectedModel = target.model;
      } catch (validationErr) {
        return res.status(400).json({
          error: validationErr instanceof Error ? validationErr.message : 'Invalid model.',
        });
      }
    }

    if (Object.keys(updates).length === 0) {
      const [projectName, codebaseProjectName] = await Promise.all([
        resolveProjectName(ownership.conversation.projectId),
        resolveCodebaseProjectName(ownership.conversation.codebaseProjectId),
      ]);
      return res.status(200).json({
        conversation: serializeConversationSummary(ownership.conversation, {
          unlocked: true,
          projectName,
          codebaseProjectName,
          codebaseProjectNameResolved: true,
        }),
      });
    }

    const updated = await Conversation.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: 'after' }
    )
      .populate('projectId', 'name')
      .populate('codebaseProjectId', 'projectName')
      .lean();

    if (!updated) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    return res.status(200).json({
      conversation: serializeConversationSummary(updated, { unlocked: true }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(
        res,
        ownership.conversation,
        'Conversation is locked. Unlock it before deleting.'
      );
    }

    await connectDB();
    await Promise.all([
      deleteStoredAttachmentFiles({ conversationId: id }),
      Message.deleteMany({ conversationId: id }),
      Conversation.deleteOne({ _id: id }),
    ]);

    removeUnlockedConversationFromCookie(req, res, req.auth.user.id, id);
    return res.status(200).json({ success: true });
  } catch (err) {
    return next(err);
  }
}

export async function shareConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (ownership.conversation.isLocked) {
      return res.status(423).json({
        error: 'Locked conversations cannot be shared. Remove the lock first.',
        code: 'CONVERSATION_LOCKED',
        locked: true,
      });
    }

    await connectDB();

    const regenerate = Boolean(req.body?.regenerate);
    let shareToken = ownership.conversation.shareToken;
    let sharedAt = ownership.conversation.sharedAt;
    let updatedDoc = ownership.conversation;

    if (!shareToken || regenerate) {
      shareToken = generateSecureToken(18);
      sharedAt = new Date();
      updatedDoc = await Conversation.findByIdAndUpdate(
        id,
        { $set: { shareToken, sharedAt } },
        { returnDocument: 'after' }
      )
        .populate('projectId', 'name')
        .lean();
    } else if (updatedDoc.projectId) {
      const projectName = await resolveProjectName(updatedDoc.projectId);
      return res.status(200).json({
        shareToken,
        shareUrl: `/share/${shareToken}`,
        conversation: serializeConversationSummary(updatedDoc, {
          unlocked: true,
          projectName,
        }),
      });
    }

    return res.status(200).json({
      shareToken,
      shareUrl: `/share/${shareToken}`,
      conversation: serializeConversationSummary(updatedDoc, { unlocked: true }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function unshareConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(res, ownership.conversation);
    }

    await connectDB();
    const updated = await Conversation.findByIdAndUpdate(
      id,
      { $set: { shareToken: null, sharedAt: null } },
      { returnDocument: 'after' }
    )
      .populate('projectId', 'name')
      .lean();

    return res.status(200).json({
      conversation: serializeConversationSummary(updated, { unlocked: true }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSharedConversation(req, res, next) {
  try {
    const token = String(req.params.token || '').trim();
    if (!/^[a-f0-9]{16,128}$/i.test(token)) {
      return res.status(404).json({ error: 'Shared conversation not found.' });
    }

    await connectDB();
    const conversation = await Conversation.findOne({ shareToken: token }).lean();
    if (!conversation) {
      return res.status(404).json({ error: 'Shared conversation not found or link was revoked.' });
    }

    if (conversation.isLocked) {
      return res.status(403).json({ error: 'This conversation is locked and unavailable.' });
    }

    const docs = await Message.find({ conversationId: conversation._id })
      .sort({ createdAt: 1 })
      .limit(250)
      .lean();

    const serializedMessages = docs.map((doc) => {
      const serialized = serializeMessage(doc);
      if (Array.isArray(serialized.attachments)) {
        serialized.attachments = serialized.attachments.map((att) => ({
          ...att,
          url: `/api/share/${encodeURIComponent(token)}/attachments/${encodeURIComponent(att.id)}`,
        }));
      }
      return serialized;
    });

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      conversation: {
        id: String(conversation._id),
        title: conversation.title,
        selectedProvider: conversation.provider,
        selectedModel: conversation.selectedModel,
        chatMode: conversation.chatMode,
        sharedAt: conversation.sharedAt ? new Date(conversation.sharedAt).getTime() : null,
        createdAt: new Date(conversation.createdAt).getTime(),
      },
      messages: serializedMessages,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSharedAttachmentContent(req, res, next) {
  try {
    const token = String(req.params.token || '').trim();
    const attachmentId = String(req.params.attachmentId || '').trim();
    if (!/^[a-f0-9]{16,128}$/i.test(token) || !mongoose.Types.ObjectId.isValid(attachmentId)) {
      return res.status(404).json({ error: 'Attachment not found.' });
    }

    await connectDB();
    const conversation = await Conversation.findOne({ shareToken: token }).lean();
    if (!conversation || conversation.isLocked) {
      return res.status(404).json({ error: 'Shared attachment unavailable.' });
    }

    const attachment = await Attachment.findOne({
      _id: attachmentId,
      conversationId: conversation._id,
    }).lean();
    if (!attachment) {
      return res.status(404).json({ error: 'Shared attachment not found.' });
    }

    const buffer = await readAttachmentBuffer(attachment).catch(() => null);
    if (!buffer) {
      return res.status(404).json({ error: 'Attachment file unavailable.' });
    }

    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).send(buffer);
  } catch (err) {
    return next(err);
  }
}

export async function lockConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (ownership.conversation.isLocked && !isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(
        res,
        ownership.conversation,
        'Unlock the conversation before changing its passcode.'
      );
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = lockConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid passcode.',
      });
    }

    const lockHash = await hashPassword(parsed.data.passcode);

    await connectDB();
    const updated = await Conversation.findByIdAndUpdate(
      id,
      {
        $set: {
          isLocked: true,
          lockHash,
          shareToken: null,
          sharedAt: null,
        },
      },
      { returnDocument: 'after' }
    )
      .populate('projectId', 'name')
      .lean();

    // Immediately engage lock in the browser cookie so locked state takes effect right away
    removeUnlockedConversationFromCookie(req, res, req.auth.user.id, id);

    return res.status(200).json({
      conversation: serializeConversationSummary(updated, { unlocked: false }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function unlockConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = unlockConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Passcode is required.',
      });
    }

    await connectDB();
    const doc = await Conversation.findById(id)
      .select('+lockHash')
      .populate('projectId', 'name')
      .populate('codebaseProjectId', 'projectName')
      .lean();

    if (!doc) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    if (!doc.isLocked || !doc.lockHash) {
      return res.status(400).json({ error: 'This conversation is not locked.' });
    }

    const isValid = await verifyPassword(parsed.data.passcode, doc.lockHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Incorrect passcode.' });
    }

    addUnlockedConversationToCookie(req, res, req.auth.user.id, id);

    const limit = 50;
    const recentDocs = await Message.find({ conversationId: id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = recentDocs.length > limit;
    const bounded = hasMore ? recentDocs.slice(0, limit) : recentDocs;
    const chronological = [...bounded].reverse();
    const nextCursor =
      hasMore && chronological.length > 0 ? new Date(chronological[0].createdAt).toISOString() : null;

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      unlocked: true,
      conversation: serializeConversationSummary(doc, { unlocked: true }),
      messages: chronological.map(serializeMessage),
      pagination: { hasMore, nextCursor },
    });
  } catch (err) {
    return next(err);
  }
}

export async function relockConversation(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!ownership.conversation.isLocked) {
      return res.status(400).json({ error: 'Set a passcode first to lock this conversation.' });
    }

    removeUnlockedConversationFromCookie(req, res, req.auth.user.id, id);
    const projectName = await resolveProjectName(ownership.conversation.projectId);

    return res.status(200).json({
      conversation: serializeConversationSummary(ownership.conversation, {
        unlocked: false,
        projectName,
      }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function removeConversationLock(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    await connectDB();
    const doc = await Conversation.findById(id).select('+lockHash').lean();
    if (!doc) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }
    if (!doc.isLocked) {
      return res.status(400).json({ error: 'This conversation is not locked.' });
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = unlockConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Passcode is required to remove the lock.',
      });
    }

    const isValid = await verifyPassword(parsed.data.passcode, doc.lockHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Incorrect passcode.' });
    }

    const updated = await Conversation.findByIdAndUpdate(
      id,
      { $set: { isLocked: false, lockHash: null } },
      { returnDocument: 'after' }
    )
      .populate('projectId', 'name')
      .lean();

    removeUnlockedConversationFromCookie(req, res, req.auth.user.id, id);

    return res.status(200).json({
      conversation: serializeConversationSummary(updated, { unlocked: true }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMessages(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(res, ownership.conversation);
    }

    await connectDB();

    const limitParam = Number(req.query.limit || '50');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 50;
    const beforeParam = req.query.before;

    const query = { conversationId: id };
    if (beforeParam) {
      const beforeDate = new Date(String(beforeParam));
      if (!Number.isNaN(beforeDate.getTime())) {
        query.createdAt = { $lt: beforeDate };
      }
    }

    const docs = await Message.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = docs.length > limit;
    const bounded = hasMore ? docs.slice(0, limit) : docs;
    const chronological = [...bounded].reverse();
    const nextCursor =
      hasMore && chronological.length > 0 ? new Date(chronological[0].createdAt).toISOString() : null;

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      messages: chronological.map(serializeMessage),
      pagination: { hasMore, nextCursor },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createMessage(req, res, next) {
  try {
    const { id } = req.params;
    const ownership = await validateConversationOwnership(
      id,
      req.auth.user.id,
      req.auth.user.role === 'admin'
    );
    if (!ownership.ok) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    if (!isConversationUnlocked(req, ownership.conversation)) {
      return sendLockedResponse(
        res,
        ownership.conversation,
        'Conversation is locked. Unlock it before sending messages.'
      );
    }

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = createMessageSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid message payload.',
      });
    }

    await connectDB();

    const now = new Date();
    const created = await Message.create({
      conversationId: id,
      userId: ownership.conversation.userId,
      role: parsed.data.role,
      content: parsed.data.content,
      provider: parsed.data.provider,
      model: parsed.data.model,
      mode: parsed.data.mode || ownership.conversation.chatMode || 'ask',
      agentData: parsed.data.agentData,
      createdAt: now,
    });

    const convUpdates = { lastMessageAt: now };
    if (parsed.data.role === 'user' && ownership.conversation.title === 'New Chat') {
      convUpdates.title = deriveConversationTitle(parsed.data.content);
    }
    if (parsed.data.provider) convUpdates.provider = parsed.data.provider;
    if (parsed.data.model) convUpdates.selectedModel = parsed.data.model;

    await Conversation.updateOne({ _id: id }, { $set: convUpdates });

    return res.status(201).json({ message: serializeMessage(created.toObject()) });
  } catch (err) {
    return next(err);
  }
}
