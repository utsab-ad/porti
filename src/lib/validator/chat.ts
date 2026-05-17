// lib/validators/chat.ts
import { z } from 'zod';
import { MODELS } from '../ai/provider/groq';

export const messageRoleSchema = z.enum(['system', 'user', 'assistant', 'tool']);

export const createSessionSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  model: z.string().refine((m) => m in MODELS, { message: 'Invalid model' }),
  metadata: z.record(z.unknown()).optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().min(1).max(50000),
  model: z.string().refine((m) => m in MODELS),
  parentId: z.string().cuid().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export const listSessionsSchema = z.object({
  limit: z.number().min(1).max(100).default(20),
  cursor: z.string().optional(),
  archived: z.boolean().optional(),
});

export const usageQuerySchema = z.object({
  period: z.enum(['today', 'week', 'month', 'total']).default('total'),
  model: z.string().optional(),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type SendMessageInput = z.infer<typeof sendMessageSchema>;