import { z } from 'zod';

export const chatMessageInputSchema = z.object({
  role: z.enum(['user', 'assistant', 'model']),
  content: z.string().trim().min(1, 'Message content cannot be empty.').max(15000),
});

export const agentApproveSchema = z.object({
  runId: z.string().trim().min(1),
  approvalId: z.string().trim().min(1),
  decision: z.enum(['approve', 'reject']),
  note: z.string().max(1000).optional(),
});
