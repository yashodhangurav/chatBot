import { z } from 'zod';

export const connectGithubProjectSchema = z.object({
  repositoryUrl: z
    .string({
      required_error: 'GitHub repository URL is required.',
      invalid_type_error: 'GitHub repository URL must be a string.',
    })
    .trim()
    .min(1, 'GitHub repository URL is required.')
    .max(400, 'Repository URL is too long.')
    .refine(
      (val) => /^https?:\/\/(www\.)?github\.com\/[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+/i.test(val),
      'Please enter a valid public GitHub repository URL (e.g. https://github.com/owner/repo).'
    ),
  projectName: z.string().trim().min(1).max(120).nullish(),
  branch: z
    .string()
    .trim()
    .max(120)
    .regex(/^[a-zA-Z0-9._/-]*$/, 'Invalid branch name.')
    .nullish(),
});

const codebaseMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'model']),
  content: z
    .string({
      required_error: 'Question / message content is required.',
      invalid_type_error: 'Message content must be a string.',
    })
    .trim()
    .min(1, 'Question cannot be empty.')
    .max(15000),
  attachmentIds: z.array(z.string().trim().min(1)).max(6).nullish(),
});

export const codebaseChatSchema = z
  .object({
    messages: z.array(codebaseMessageSchema).min(1).max(100).nullish(),
    question: z
      .string({ invalid_type_error: 'Question must be a non-empty string.' })
      .trim()
      .min(1, 'Question cannot be empty.')
      .max(15000)
      .optional(),
    provider: z.enum(['gemini', 'groq', 'ollama']).nullish(),
    model: z.string().trim().max(120).nullish(),
    conversationId: z.string().trim().min(1).max(64).nullish(),
    selectedFilePath: z.string().trim().max(600).nullish(),
    saveMessages: z.boolean().nullish(),
    createConversationIfMissing: z.boolean().nullish(),
  })
  .refine(
    (data) => (Array.isArray(data.messages) && data.messages.length > 0) || Boolean(data.question),
    {
      message: 'Please provide a question or at least one message.',
      path: ['messages'],
    }
  );
