import { connectDB } from '../config/database.js';
import {
  CodebaseChunk,
  CodebaseFile,
  CodebaseProject,
  Conversation,
  Message,
  PasswordResetToken,
  Session,
  User,
} from '../models/index.js';
import { revokeAllUserSessions } from '../services/session.service.js';
import { validateProviderAndModel } from '../services/ai/models.service.js';
import { hashPassword, validatePasswordStrength, verifyPassword } from '../utils/password.js';
import { deleteStoredAttachmentFiles } from '../services/attachments/attachmentStorage.service.js';
import { stripUnsafeMongoKeys } from '../utils/sanitize.js';
import { serializeUser } from '../utils/serializers.js';
import { clearSessionCookie } from '../utils/tokens.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from '../validators/user.validator.js';

export async function getProfile(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  return res.status(200).json({ user: req.auth.user });
}

export async function updateProfile(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = updateProfileSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid profile update payload.',
      });
    }

    const updates = {};
    if (parsed.data.name !== undefined) updates.name = parsed.data.name;
    if (parsed.data.avatar !== undefined) updates.avatar = parsed.data.avatar;

    if (parsed.data.preferences) {
      const prefs = parsed.data.preferences;
      if (prefs.theme !== undefined) updates['preferences.theme'] = prefs.theme;
      if (prefs.preferredChatMode !== undefined) {
        updates['preferences.preferredChatMode'] = prefs.preferredChatMode;
      }
      if (prefs.voiceLanguage !== undefined) updates['preferences.voiceLanguage'] = prefs.voiceLanguage;
      if (prefs.speechRate !== undefined) updates['preferences.speechRate'] = prefs.speechRate;
      if (prefs.autoSpeak !== undefined) updates['preferences.autoSpeak'] = prefs.autoSpeak;

      if (prefs.preferredProvider !== undefined || prefs.preferredModel !== undefined) {
        try {
          const target = validateProviderAndModel(
            prefs.preferredProvider ?? req.auth.user.preferences.preferredProvider,
            prefs.preferredModel
          );
          updates['preferences.preferredProvider'] = target.provider;
          updates['preferences.preferredModel'] = target.model;
        } catch (validationErr) {
          return res.status(400).json({
            error: validationErr instanceof Error ? validationErr.message : 'Invalid model preference.',
          });
        }
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(200).json({ user: req.auth.user });
    }

    await connectDB();
    const updatedUser = await User.findByIdAndUpdate(
      req.auth.user.id,
      { $set: updates },
      { returnDocument: 'after' }
    ).lean();

    if (!updatedUser) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    return res.status(200).json({ user: serializeUser(updatedUser) });
  } catch (err) {
    return next(err);
  }
}

export async function changePassword(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = changePasswordSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid password payload.',
      });
    }

    const { currentPassword, newPassword } = parsed.data;
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ error: strength.errors[0] });
    }

    await connectDB();

    const userDoc = await User.findById(req.auth.user.id).select('+passwordHash').lean();
    if (!userDoc || !userDoc.passwordHash) {
      return res.status(400).json({
        error: 'Password authentication is not configured for this account.',
      });
    }

    const validCurrent = await verifyPassword(currentPassword, userDoc.passwordHash);
    if (!validCurrent) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const nextHash = await hashPassword(newPassword);
    await User.updateOne({ _id: userDoc._id }, { $set: { passwordHash: nextHash } });

    await revokeAllUserSessions(req.auth.user.id, req.auth.sessionId);

    return res.status(200).json({ message: 'Password updated successfully.' });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const cleanBody = stripUnsafeMongoKeys(req.body || {});
    const parsed = deleteAccountSchema.safeParse(cleanBody);
    if (!parsed.success) {
      return res.status(400).json({
        error:
          parsed.error.issues[0]?.message ||
          'Please provide your password and type DELETE to confirm.',
      });
    }

    await connectDB();

    const userId = req.auth.user.id;
    const userDoc = await User.findById(userId).select('+passwordHash').lean();
    if (!userDoc || !userDoc.passwordHash) {
      return res.status(404).json({ error: 'User account not found.' });
    }

    const validPassword = await verifyPassword(parsed.data.password, userDoc.passwordHash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Incorrect password.' });
    }

    await Promise.all([
      deleteStoredAttachmentFiles({ userId }),
      CodebaseChunk.deleteMany({ userId }),
      CodebaseFile.deleteMany({ userId }),
      CodebaseProject.deleteMany({ userId }),
      Message.deleteMany({ userId }),
      Conversation.deleteMany({ userId }),
      Session.deleteMany({ userId }),
      PasswordResetToken.deleteMany({ userId }),
    ]);
    await User.deleteOne({ _id: userId });

    clearSessionCookie(res, req);
    return res.status(200).json({ success: true });
  } catch (err) {
    return next(err);
  }
}
