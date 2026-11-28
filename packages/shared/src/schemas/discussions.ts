import { z } from 'zod';
import { DISCUSSION_CATEGORIES, REPORT_TARGETS } from '../enums';
import { idSchema, paginationQuerySchema } from './common';

export const createThreadSchema = z.object({
  title: z.string().trim().min(5).max(140),
  body: z.string().trim().min(20, 'Add more detail (at least 20 characters)').max(10000),
  category: z.enum(DISCUSSION_CATEGORIES),
});

export const updateThreadSchema = z.object({
  title: z.string().trim().min(5).max(140).optional(),
  body: z.string().trim().min(20).max(10000).optional(),
  category: z.enum(DISCUSSION_CATEGORIES).optional(),
});

export const createReplySchema = z.object({
  body: z.string().trim().min(2).max(5000),
});

export const threadModerationSchema = z.object({
  pinned: z.boolean().optional(),
  locked: z.boolean().optional(),
});

export const markAnswerSchema = z.object({
  replyId: idSchema,
});

export const reportContentSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: idSchema,
  reason: z.string().trim().min(10).max(500),
});

export const reportResolveSchema = z.object({
  status: z.enum(['RESOLVED', 'DISMISSED']),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const discussionQuerySchema = paginationQuerySchema.extend({
  category: z.enum(DISCUSSION_CATEGORIES).optional(),
});

export const reportQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['OPEN', 'RESOLVED', 'DISMISSED']).default('OPEN'),
});
