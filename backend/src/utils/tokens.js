import crypto from 'node:crypto';
import { envConfig } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'yindra_session';
export const SESSION_TTL_DAYS = 7;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;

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
