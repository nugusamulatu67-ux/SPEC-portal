import { z } from 'zod';
import { PROJECT_STATUSES, PROJECT_VISIBILITIES } from '../enums';
import {
  idSchema,
  optionalIsoDateTimeSchema,
  optionalUrlSchema,
  paginationQuerySchema,
} from './common';

const projectBase = z.object({
  title: z.string().trim().min(3).max(140),
  summary: z.string().trim().min(10, 'Add a short summary').max(300),
  description: z.string().trim().min(20, 'Add a description of at least 20 characters').max(20000),
  technologies: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  requiredSkills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  category: z.string().trim().max(60).optional().or(z.literal('')),
  coverImageUrl: optionalUrlSchema,
  visibility: z.enum(PROJECT_VISIBILITIES).default('PUBLIC'),
  githubUrl: optionalUrlSchema,
  demoUrl: optionalUrlSchema,
});

export const createProjectSchema = projectBase;

export const updateProjectSchema = projectBase.partial();

export const projectDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const projectStatusSchema = z.object({
  status: z.enum(PROJECT_STATUSES),
});

export const projectApplicationSchema = z.object({
  message: z.string().trim().min(10, 'Tell the team how you can contribute').max(800),
});

export const projectApplicationDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const projectQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PROJECT_STATUSES).optional(),
  technology: z.string().trim().max(40).optional(),
  category: z.string().trim().max(60).optional(),
  visibility: z.enum(PROJECT_VISIBILITIES).optional(),
  mine: z.coerce.boolean().optional(),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  dueDate: optionalIsoDateTimeSchema,
  sortOrder: z.number().int().min(0).max(1000).optional(),
});

export const milestoneUpdateSchema = milestoneSchema.partial().extend({
  completed: z.boolean().optional(),
});

export const taskSchema = z.object({
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(2000).optional().or(z.literal('')),
  status: z.enum(['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE']).default('TODO'),
  milestoneId: idSchema.nullable().optional(),
  assigneeId: idSchema.nullable().optional(),
  dueDate: optionalIsoDateTimeSchema,
});

export const taskUpdateSchema = taskSchema.partial();

export const projectUpdatePostSchema = z.object({
  title: z.string().trim().min(2).max(140),
  body: z.string().trim().min(5).max(5000),
});

export const addProjectMemberSchema = z.object({
  userId: idSchema,
});

export const projectMemberRoleSchema = z.object({
  role: z.enum(['LEADER', 'MEMBER']),
});

export type ProjectFormValues = z.infer<typeof projectBase>;
