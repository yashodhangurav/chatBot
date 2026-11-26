import crypto from 'node:crypto';
import { envConfig } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'yindra_session';
export const UNLOCK_COOKIE_NAME = 'yindra_unlocked';
export const SESSION_TTL_DAYS = 7;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const UNLOCK_TTL_MS = 12 * 60 * 60 * 1000;

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

export function generateSecureToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

export function hashSessionToken(rawToken) {
  return crypto.createHmac('sha256', getSessionSecret()).update(rawToken).digest('hex');
}

export function hashOpaqueToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isHttpsRequest(req) {
  if (req) {
    const forwardedProto = req.headers['x-forwarded-proto'];
    if (typeof forwardedProto === 'string') {
      return forwardedProto.split(',')[0].trim().toLowerCase() === 'https';
    }
    if (req.secure || req.protocol === 'https') {
      return true;
    }
  }
  return envConfig.appUrl.startsWith('https://');
}

export function getSessionCookieOptions(expiresAt, req) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    expires: expiresAt,
    path: '/',
  };
}

export function setSessionCookie(res, rawToken, expiresAt, req) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, getSessionCookieOptions(expiresAt, req));
}

export function clearSessionCookie(res, req) {
  res.cookie(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    expires: new Date(0),
    maxAge: 0,
    path: '/',
  });
}

function signUnlockPayload(encodedPayload) {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`unlock:${encodedPayload}`)
    .digest('hex');
}

export function getUnlockedConversationIds(req, userId) {
  const uid = userId ? String(userId) : '';
  const raw = req?.cookies?.[UNLOCK_COOKIE_NAME];
  if (!uid || !raw || typeof raw !== 'string') {
    return new Set();
  }

  const dotIndex = raw.indexOf('.');
  if (dotIndex <= 0) {
    return new Set();
  }

  const encodedPayload = raw.slice(0, dotIndex);
  const signature = raw.slice(dotIndex + 1);
  if (!encodedPayload || !signature) {
    return new Set();
  }

  try {
    const expected = signUnlockPayload(encodedPayload);
    if (signature.length !== expected.length) {
      return new Set();
    }
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (!crypto.timingSafeEqual(sigBuf, expBuf)) {
      return new Set();
    }

    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
    if (
      !decoded ||
      String(decoded.uid) !== uid ||
      typeof decoded.exp !== 'number' ||
      decoded.exp <= Date.now() ||
      !Array.isArray(decoded.ids)
    ) {
      return new Set();
    }

    return new Set(decoded.ids.map((id) => String(id)));
  } catch {
    return new Set();
  }
}

export function isConversationUnlocked(req, conversation) {
  if (!conversation?.isLocked) return true;
  const uid = req?.auth?.user?.id;
  if (!uid) return false;
  return getUnlockedConversationIds(req, uid).has(String(conversation._id));
}

export function setUnlockedConversationCookie(res, req, userId, unlockedIds) {
  const ids = Array.from(unlockedIds).map(String).slice(-40);
  if (ids.length === 0) {
    clearUnlockCookie(res, req);
    return;
  }

  const expiresAt = new Date(Date.now() + UNLOCK_TTL_MS);
  const payload = {
    uid: String(userId),
    exp: expiresAt.getTime(),
    ids,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signUnlockPayload(encodedPayload);

  res.cookie(UNLOCK_COOKIE_NAME, `${encodedPayload}.${signature}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    expires: expiresAt,
    path: '/',
  });
}

export function addUnlockedConversationToCookie(req, res, userId, conversationId) {
  const unlockedIds = getUnlockedConversationIds(req, userId);
  const targetId = String(conversationId);
  unlockedIds.delete(targetId);
  unlockedIds.add(targetId);
  setUnlockedConversationCookie(res, req, userId, unlockedIds);
}

export function removeUnlockedConversationFromCookie(req, res, userId, conversationId) {
  const unlockedIds = getUnlockedConversationIds(req, userId);
  unlockedIds.delete(String(conversationId));
  setUnlockedConversationCookie(res, req, userId, unlockedIds);
}

export function clearUnlockCookie(res, req) {
  res.cookie(UNLOCK_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttpsRequest(req),
    expires: new Date(0),
    maxAge: 0,
    path: '/',
  });
}
