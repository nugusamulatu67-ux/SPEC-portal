import { z } from 'zod';
import { DIFFICULTIES, RESOURCE_TYPES } from '../enums';
import {
  idSchema,
  optionalUrlSchema,
  paginationQuerySchema,
  slugSchema,
  urlSchema,
} from './common';

export const learningCategorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().or(z.literal('')),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

const trackBase = z.object({
  title: z.string().trim().min(3).max(140),
  slug: slugSchema.optional(),
  description: z.string().trim().min(10).max(3000),
  categoryId: idSchema,
  difficulty: z.enum(DIFFICULTIES),
  prerequisites: z.string().trim().max(1000).optional().or(z.literal('')),
  estimatedMinutes: z.number().int().min(0).max(100000).optional().nullable(),
  published: z.boolean().default(false),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  coverImageUrl: optionalUrlSchema,
});

export const createTrackSchema = trackBase;
export const updateTrackSchema = trackBase.partial();

export const moduleSchema = z.object({
  trackId: idSchema,
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1000).optional().or(z.literal('')),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const moduleUpdateSchema = moduleSchema.partial();

export const lessonSchema = z.object({
  moduleId: idSchema,
  title: z.string().trim().min(2).max(160),
  contentMarkdown: z.string().max(50000).default(''),
  videoUrl: optionalUrlSchema,
  estimatedMinutes: z.number().int().min(0).max(1000).optional().nullable(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const lessonUpdateSchema = lessonSchema.partial();

export const resourceSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  url: urlSchema,
  type: z.enum(RESOURCE_TYPES),
  category: z.string().trim().max(60).optional().or(z.literal('')),
  trackId: idSchema.nullable().optional(),
  published: z.boolean().default(true),
});

export const resourceUpdateSchema = resourceSchema.partial();

export const learningQuerySchema = paginationQuerySchema.extend({
  categoryId: idSchema.optional(),
  difficulty: z.enum(DIFFICULTIES).optional(),
  publishedOnly: z.coerce.boolean().optional(),
});

export const completeLessonSchema = z.object({
  completed: z.boolean().default(true),
});

export const lessonProgressQuerySchema = z.object({
  trackId: idSchema.optional(),
});
