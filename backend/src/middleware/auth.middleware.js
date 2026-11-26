import { connectDB } from '../config/database.js';
import { Conversation } from '../models/index.js';
import { verifySessionFromRawToken } from '../services/session.service.js';
import { isValidObjectId } from '../utils/sanitize.js';
import { serializeUser } from '../utils/serializers.js';
import { SESSION_COOKIE_NAME } from '../utils/tokens.js';

export async function getCurrentSession(req) {
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken) {
    return null;
  }

  const verified = await verifySessionFromRawToken(rawToken);
  if (!verified) {
    return null;
  }

  return {
    user: serializeUser(verified.user),
    sessionId: String(verified.session._id),
    rawToken,
  };
}

export async function requireAuth(req, res, next) {
  try {
    const auth = await getCurrentSession(req);
    if (!auth) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }
    req.auth = auth;
    return next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Service unavailable.';
    const isDbError = msg.toLowerCase().includes('database') || msg.toLowerCase().includes('mongodb');
    return res.status(isDbError ? 503 : 500).json({
      error: isDbError ? 'Database service temporarily unavailable.' : 'Authentication error.',
    });
  }
}

export function requireAdmin(req, res, next) {
  if (!req.auth?.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (req.auth.user.role !== 'admin') {
    return res.status(403).json({ error: 'Forbidden: administrator access required.' });
  }
  return next();
}

export async function validateConversationOwnership(conversationId, userId, isAdmin = false) {
  if (!isValidObjectId(conversationId)) {
    return { ok: false, status: 400, error: 'Invalid conversation ID.' };
  }

  await connectDB();
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) {
    return { ok: false, status: 404, error: 'Conversation not found.' };
  }

  if (!isAdmin && String(conversation.userId) !== userId) {
    return {
      ok: false,
      status: 403,
      error: 'Forbidden: you do not have access to this conversation.',
    };
  }

  return { ok: true, conversation };
}
