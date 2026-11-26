import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name cannot exceed 80 characters.')
    .optional(),
  avatar: z
    .string()
    .trim()
    .max(500)
    .refine(
      (val) => val === '' || val.startsWith('https://') || val.startsWith('/'),
      'Avatar URL must start with https:// or /'
    )
    .optional(),
  preferences: z
    .object({
      theme: z.enum(['system', 'light', 'dark']).optional(),
      preferredProvider: z.enum(['gemini', 'groq', 'ollama']).optional(),
      preferredModel: z.string().trim().max(120).optional(),
      preferredChatMode: z.enum(['ask', 'agent']).optional(),
      voiceLanguage: z.enum(['en-IN', 'hi-IN']).optional(),
      speechRate: z.number().min(0.7).max(1.2).optional(),
      autoSpeak: z.boolean().optional(),
    })
    .optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: z.string().min(1, 'New password is required.'),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Current password is required to delete your account.').max(128),
  confirmation: z.literal('DELETE'),
});
