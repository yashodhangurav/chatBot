import { connectDB } from '../config/database.js';
import { PasswordResetToken, User } from '../models/index.js';
import { sendTransactionalEmail } from '../services/email.service.js';
import {
  createSessionRecord,
  revokeAllUserSessions,
  revokeSessionByRawToken,
} from '../services/session.service.js';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../utils/password.js';
import { stripUnsafeMongoKeys } from '../utils/sanitize.js';
import { serializeUser } from '../utils/serializers.js';
import {
  clearSessionCookie,
  clearUnlockCookie,
  generateSecureToken,
  hashOpaqueToken,
  SESSION_COOKIE_NAME,
  setSessionCookie,
} from '../utils/tokens.js';
import { checkRateLimit, getClientIp } from '../middleware/rateLimit.middleware.js';
import { envConfig } from '../config/env.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator.js';

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

export async function register(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = registerSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid registration fields.',
      });
    }

    const { name, email, password } = parsed.data;
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.errors[0] });
    }

    await connectDB();

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(password);
    const createdUser = await User.create({
      name,
      email,
      passwordHash,
      role: 'user',
      isEmailVerified: false,
      authProvider: 'credentials',
      lastLoginAt: new Date(),
    });

    const { rawToken, expiresAt } = await createSessionRecord({
      userId: String(createdUser._id),
      userAgent: req.headers['user-agent'] || '',
      ipAddress: getClientIp(req),
    });

    setSessionCookie(res, rawToken, expiresAt, req);
    return res.status(201).json({ user: serializeUser(createdUser.toObject()) });
  } catch (err) {
    if (err && typeof err === 'object' && err.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = loginSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid login credentials.',
      });
    }

    const { email, password } = parsed.data;
    const ip = getClientIp(req);
    const acctLimit = checkRateLimit({
      key: `login-acct:${ip}:${email}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!acctLimit.allowed) {
      res.setHeader('Retry-After', String(acctLimit.retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.',
      });
    }

    await connectDB();

    const userDoc = await User.findOne({ email }).select('+passwordHash').lean();
    if (!userDoc || !userDoc.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await verifyPassword(password, userDoc.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const now = new Date();
    await User.updateOne({ _id: userDoc._id }, { $set: { lastLoginAt: now } });

    const { rawToken, expiresAt } = await createSessionRecord({
      userId: String(userDoc._id),
      userAgent: req.headers['user-agent'] || '',
      ipAddress: ip,
    });

    setSessionCookie(res, rawToken, expiresAt, req);
    return res.status(200).json({
      user: serializeUser({ ...userDoc, lastLoginAt: now }),
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res) {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (rawToken) {
      await revokeSessionByRawToken(rawToken);
    }
  } catch (err) {
    console.warn('[Auth] Logout revocation warning:', err instanceof Error ? err.message : 'Unknown error');
  }

  clearSessionCookie(res, req);
  clearUnlockCookie(res, req);
  return res.status(200).json({ success: true });
}

export async function me(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.status(200).json({ user: req.auth.user });
}

export async function forgotPassword(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = forgotPasswordSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please enter a valid email address.',
      });
    }

    const { email } = parsed.data;
    await connectDB();

    const user = await User.findOne({ email }).lean();
    let deliveryMode = 'none';

    if (user) {
      await PasswordResetToken.deleteMany({ userId: user._id, usedAt: null });

      const rawToken = generateSecureToken(32);
      const tokenHash = hashOpaqueToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

      await PasswordResetToken.create({
        userId: user._id,
        tokenHash,
        expiresAt,
      });

      const resetLink = `${envConfig.appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      const sendResult = await sendTransactionalEmail({
        to: user.email,
        subject: 'YINDRA Password Reset Request',
        text: `Reset your YINDRA password using the link below (expires in 30 minutes):\n\n${resetLink}\n\nIf you did not request this, ignore this message.`,
        html: `<p>Reset your YINDRA password using the link below (expires in 30 minutes):</p><p><a href="${resetLink}">Reset Password</a></p><p>If you did not request this, ignore this message.</p>`,
      });
      deliveryMode = sendResult.mode;
    }

    return res.status(200).json({
      message:
        'If an account exists for that email address, password reset instructions have been processed.',
      deliveryMode,
    });
  } catch (err) {
    if (err instanceof Error && err.message.toLowerCase().includes('not configured')) {
      return res.status(503).json({ error: err.message });
    }
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = resetPasswordSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid password reset request.',
      });
    }

    const { token, password } = parsed.data;
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.errors[0] });
    }

    await connectDB();

    const tokenHash = hashOpaqueToken(token);
    const resetDoc = await PasswordResetToken.findOne({
      tokenHash,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!resetDoc) {
      return res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
    }

    const user = await User.findById(resetDoc.userId);
    if (!user) {
      return res.status(404).json({ error: 'Account associated with token was not found.' });
    }

    user.passwordHash = await hashPassword(password);
    await user.save();

    resetDoc.usedAt = new Date();
    await resetDoc.save();

    await revokeAllUserSessions(String(user._id));

    clearSessionCookie(res, req);
    return res.status(200).json({
      message: 'Password has been reset successfully. Please sign in.',
    });
  } catch (err) {
    return next(err);
  }
}
