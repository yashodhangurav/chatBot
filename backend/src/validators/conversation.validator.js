import { z } from 'zod';

export const createConversationSchema = z.object({
  title: z.string().trim().max(200).optional(),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  chatMode: z.enum(['ask', 'agent']).optional(),
});

export const updateConversationSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty.').max(200).optional(),
  isArchived: z.boolean().optional(),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  chatMode: z.enum(['ask', 'agent']).optional(),
});

export const createMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1, 'Message content cannot be empty.').max(60000),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  mode: z.enum(['ask', 'agent']).optional(),
  agentData: z.record(z.string(), z.unknown()).optional(),
});
