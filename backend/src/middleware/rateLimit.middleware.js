const store = globalThis.__yindraBackendRateLimit ?? new Map();
globalThis.__yindraBackendRateLimit = store;
let lastPrune = 0;

export function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
}

export function checkRateLimit({ key, limit, windowMs }) {
  const now = Date.now();
  const windowStart = now - windowMs;

  if (now - lastPrune > 60_000) {
    lastPrune = now;
    for (const [entryKey, entry] of store.entries()) {
      if (entry.expiresAt <= now) {
        store.delete(entryKey);
      }
    }
  }

  const existing = store.get(key);
  const recentTimestamps = existing ? existing.timestamps.filter((ts) => ts > windowStart) : [];

  if (recentTimestamps.length >= limit) {
    const oldest = recentTimestamps[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + windowMs - now);
    store.set(key, {
      timestamps: recentTimestamps,
      expiresAt: oldest + windowMs,
    });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recentTimestamps.push(now);
  store.set(key, {
    timestamps: recentTimestamps,
    expiresAt: now + windowMs,
  });

  return {
    allowed: true,
    remaining: Math.max(0, limit - recentTimestamps.length),
    retryAfterSeconds: 0,
  };
}

export function createRateLimiter({ prefix, limit, windowMs, message, keyBuilder }) {
  return (req, res, next) => {
    const ip = getClientIp(req);
    const dynamicKey = keyBuilder ? keyBuilder(req, ip) : `${prefix}:${ip}`;
    const result = checkRateLimit({ key: dynamicKey, limit, windowMs });

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        error: message || 'Too many requests. Please wait before trying again.',
      });
    }

    return next();
  };
}

export const registerLimiter = createRateLimiter({
  prefix: 'register',
  limit: 20,
  windowMs: 15 * 60 * 1000,
  message: 'Too many signup attempts. Please try again later.',
});

export const loginIpLimiter = createRateLimiter({
  prefix: 'login-ip',
  limit: 60,
  windowMs: 15 * 60 * 1000,
  message: 'Too many login attempts from this network. Please wait before trying again.',
});

export const forgotPasswordLimiter = createRateLimiter({
  prefix: 'forgot',
  limit: 6,
  windowMs: 15 * 60 * 1000,
  keyBuilder: (req, ip) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    return `forgot:${ip}:${email}`;
  },
  message: 'Too many password reset requests. Please wait before trying again.',
});

export const resetPasswordLimiter = createRateLimiter({
  prefix: 'reset',
  limit: 6,
  windowMs: 15 * 60 * 1000,
});

export const aiGenerationLimiter = createRateLimiter({
  prefix: 'ai',
  limit: 60,
  windowMs: 60 * 1000,
  keyBuilder: (req, ip) => `ai:${req.auth?.user?.id || ip}`,
  message: 'AI generation rate limit reached. Please wait a moment.',
});

export const generalApiLimiter = createRateLimiter({
  prefix: 'api',
  limit: 240,
  windowMs: 60 * 1000,
  keyBuilder: (req, ip) => `api:${req.auth?.user?.id || ip}`,
});
