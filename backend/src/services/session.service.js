import { connectDB } from '../config/database.js';
import { Session, User } from '../models/index.js';
import {
  generateSecureToken,
  hashSessionToken,
  SESSION_TTL_MS,
} from '../utils/tokens.js';

export async function createSessionRecord({ userId, userAgent = '', ipAddress = '' }) {
  await connectDB();

  const rawToken = generateSecureToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  const session = await Session.create({
    userId,
    tokenHash,
    expiresAt,
    isRevoked: false,
    userAgent: String(userAgent).slice(0, 300),
    ipAddress: String(ipAddress).slice(0, 100),
  });

  return { rawToken, session, expiresAt };
}

export async function verifySessionFromRawToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string' || rawToken.length < 32 || rawToken.length > 256) {
    return null;
  }

  await connectDB();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();

  const session = await Session.findOne({
    tokenHash,
    isRevoked: false,
    expiresAt: { $gt: now },
  }).lean();

  if (!session) {
    return null;
  }

  const user = await User.findById(session.userId).lean();
  if (!user) {
    return null;
  }

  return { user, session };
}

export async function revokeSessionByRawToken(rawToken) {
  if (!rawToken) return;
  await connectDB();
  const tokenHash = hashSessionToken(rawToken);
  await Session.updateOne({ tokenHash }, { $set: { isRevoked: true } });
}

export async function revokeAllUserSessions(userId, exceptSessionId) {
  await connectDB();
  const filter = { userId, isRevoked: false };
  if (exceptSessionId) {
    filter._id = { $ne: exceptSessionId };
  }
  await Session.updateMany(filter, { $set: { isRevoked: true } });
}
