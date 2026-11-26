import { connectDB } from '../config/database.js';
import { Conversation, Message } from '../models/index.js';
import { validateConversationOwnership } from '../middleware/auth.middleware.js';
import { validateProviderAndModel } from '../services/ai/models.service.js';
import { escapeRegex, sanitizePlainText, stripUnsafeMongoKeys } from '../utils/sanitize.js';
import {
  deriveConversationTitle,
  serializeConversationSummary,
  serializeMessage,
} from '../utils/serializers.js';
import {
  createConversationSchema,
  createMessageSchema,
  updateConversationSchema,
} from '../validators/conversation.validator.js';

export async function listConversations(req, res, next) {
  try {
    await connectDB();

    const rawSearch = sanitizePlainText(String(req.query.search || ''), 120);
    const archivedParam = String(req.query.archived || 'false').toLowerCase();
    const limitParam = Number(req.query.limit || '25');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 50) : 25;
    const cursorParam = req.query.cursor;

    const query = { userId: req.auth.user.id };
    if (archivedParam === 'true') query.isArchived = true;
    else if (archivedParam === 'false') query.isArchived = false;

    if (rawSearch) {
      query.title = { $regex: escapeRegex(rawSearch), $options: 'i' };
    }

    if (cursorParam) {
      const cursorDate = new Date(String(cursorParam));
      if (!Number.isNaN(cursorDate.getTime())) {
        query.updatedAt = { $lt: cursorDate };
      }
    }

    const docs = await Conversation.find(query)
      .sort({ updatedAt: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = docs.length > limit;
    const slice = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor =
      hasMore && slice.length > 0 ? new Date(slice[slice.length - 1].updatedAt).toISOString() : null;

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      conversations: slice.map(serializeConversationSummary),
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

    const title = sanitizePlainText(parsed.data.title || 'New Chat', 200) || 'New Chat';
    const created = await Conversation.create({
      userId: req.auth.user.id,
      title,
      provider: target.provider,
      selectedModel: target.model,
      chatMode: parsed.data.chatMode ?? prefs.preferredChatMode ?? 'ask',
      isArchived: false,
      lastMessageAt: new Date(),
    });

    return res.status(201).json({ conversation: serializeConversationSummary(created.toObject()) });
  } catch (err) {
    return next(err);
  }
}

export async function clearAllConversations(req, res, next) {
  try {
    await connectDB();
    const userId = req.auth.user.id;
    await Promise.all([Message.deleteMany({ userId }), Conversation.deleteMany({ userId })]);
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

    const limitParam = Number(req.query.limit || '50');
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 50;

    const recentDocs = await Message.find({ conversationId: id })
      .sort({ createdAt: -1 })
      .limit(limit + 1)
      .lean();

    const hasMore = recentDocs.length > limit;
    const bounded = hasMore ? recentDocs.slice(0, limit) : recentDocs;
    const chronological = [...bounded].reverse();
    const oldestCursor =
      hasMore && chronological.length > 0 ? new Date(chronological[0].createdAt).toISOString() : null;

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.status(200).json({
      conversation: serializeConversationSummary(ownership.conversation),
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

    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = updateConversationSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid update payload.',
      });
    }

    const updates = {};
    if (parsed.data.title !== undefined) {
      const cleanTitle = sanitizePlainText(parsed.data.title, 200);
      if (!cleanTitle) return res.status(400).json({ error: 'Title cannot be empty.' });
      updates.title = cleanTitle;
    }
    if (parsed.data.isArchived !== undefined) updates.isArchived = parsed.data.isArchived;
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
      return res.status(200).json({ conversation: serializeConversationSummary(ownership.conversation) });
    }

    const updated = await Conversation.findByIdAndUpdate(
      id,
      { $set: updates },
      { returnDocument: 'after' }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'Conversation not found.' });
    }

    return res.status(200).json({ conversation: serializeConversationSummary(updated) });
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

    await connectDB();
    await Promise.all([
      Message.deleteMany({ conversationId: id }),
      Conversation.deleteOne({ _id: id }),
    ]);

    return res.status(200).json({ success: true });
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
      .sort({ createdAt: -1 })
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
