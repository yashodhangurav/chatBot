import { envConfig } from '../config/env.js';

/**
 * Validates Origin/Referer against FRONTEND_URL and configured allowed origins
 * on mutating API calls to block cross-site CSRF from untrusted origins.
 */
export function verifyCsrfOrigin(req, res, next) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }

  const allowedOrigins = envConfig.getAllowedOrigins();
  const originHeader = req.headers.origin;
  if (originHeader) {
    if (!allowedOrigins.has(originHeader)) {
      return res.status(403).json({ error: 'Cross-origin request rejected.' });
    }
    return next();
  }

  const refererHeader = req.headers.referer;
  if (refererHeader) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!allowedOrigins.has(refOrigin)) {
        return res.status(403).json({ error: 'Cross-origin referer rejected.' });
      }
      return next();
    } catch {
      return res.status(403).json({ error: 'Invalid referer header.' });
    }
  }

  return next();
}
