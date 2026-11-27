import { z } from 'zod';

export const createConversationSchema = z.object({
  title: z.string().trim().max(200).optional(),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  chatMode: z.enum(['ask', 'agent']).optional(),
  projectId: z.string().trim().min(1).max(64).nullable().optional(),
  codebaseProjectId: z.string().trim().min(1).max(64).nullable().optional(),
});

export const updateConversationSchema = z.object({
  title: z.string().trim().min(1, 'Title cannot be empty.').max(200).optional(),
  isArchived: z.boolean().optional(),
  isPinned: z.boolean().optional(),
  projectId: z.string().trim().min(1).max(64).nullable().optional(),
  codebaseProjectId: z.string().trim().min(1).max(64).nullable().optional(),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  chatMode: z.enum(['ask', 'agent']).optional(),
});

export const lockConversationSchema = z.object({
  passcode: z
    .string()
    .trim()
    .min(4, 'Passcode must be at least 4 characters.')
    .max(64, 'Passcode cannot exceed 64 characters.'),
});

export const unlockConversationSchema = z.object({
  passcode: z.string().trim().min(1, 'Passcode is required.').max(64),
});

export const createProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Project name cannot be empty.')
    .max(100, 'Project name cannot exceed 100 characters.'),
  description: z.string().trim().max(400).optional(),
});

export const updateProjectSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Project name cannot be empty.')
    .max(100, 'Project name cannot exceed 100 characters.')
    .optional(),
  description: z.string().trim().max(400).optional(),
});

export const createMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().trim().min(1, 'Message content cannot be empty.').max(60000),
  provider: z.enum(['gemini', 'groq', 'ollama']).optional(),
  model: z.string().trim().max(120).optional(),
  mode: z.enum(['ask', 'agent']).optional(),
  agentData: z.record(z.string(), z.unknown()).optional(),
});
