import { z } from 'zod';
import { CHALLENGE_STATUSES, CHALLENGE_TYPES, DIFFICULTIES, SUBMISSION_STATUSES } from '../enums';
import {
  idSchema,
  optionalIsoDateTimeSchema,
  optionalUrlSchema,
  paginationQuerySchema,
  slugSchema,
} from './common';

const challengeBase = z.object({
  title: z.string().trim().min(3).max(160),
  slug: slugSchema.optional(),
  description: z.string().trim().min(20).max(30000),
  difficulty: z.enum(DIFFICULTIES),
  category: z.string().trim().min(2).max(60),
  languages: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
  inputOutputExamples: z.string().trim().max(5000).optional().or(z.literal('')),
  constraints: z.string().trim().max(5000).optional().or(z.literal('')),
  deadline: optionalIsoDateTimeSchema,
  points: z.number().int().min(10).max(1000),
  type: z.enum(CHALLENGE_TYPES).default('MANUAL'),
  status: z.enum(CHALLENGE_STATUSES).default('DRAFT'),
  automatedConfig: z.string().trim().max(3000).optional().or(z.literal('')),
});

export const createChallengeSchema = challengeBase;
export const updateChallengeSchema = challengeBase.partial();

export const challengeQuerySchema = paginationQuerySchema.extend({
  difficulty: z.enum(DIFFICULTIES).optional(),
  status: z.enum(CHALLENGE_STATUSES).optional(),
  category: z.string().trim().max(60).optional(),
});

export const submissionSchema = z
  .object({
    repoUrl: optionalUrlSchema,
    fileUrl: optionalUrlSchema,
    answerText: z.string().trim().max(20000).optional().or(z.literal('')),
  })
  .refine(
    (v) =>
      Boolean(v.repoUrl && v.repoUrl.length > 0) ||
      Boolean(v.fileUrl && v.fileUrl.length > 0) ||
      Boolean(v.answerText && v.answerText.length >= 10),
    {
      message:
        'Provide a repository link, a file link, or a written answer of at least 10 characters',
    },
  );

export const reviewSubmissionSchema = z.object({
  status: z.enum([SUBMISSION_STATUSES[2], SUBMISSION_STATUSES[3]]),
  score: z.number().int().min(0).max(1000),
  feedback: z.string().trim().max(3000).optional().or(z.literal('')),
});

export const submissionQuerySchema = paginationQuerySchema.extend({
  challengeId: idSchema.optional(),
  status: z.enum(SUBMISSION_STATUSES).optional(),
});
