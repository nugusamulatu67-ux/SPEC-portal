import { z } from 'zod';
import { APPLICATION_DECISIONS, ROLES, USER_STATUSES } from '../enums';
import { idSchema, paginationQuerySchema } from './common';

export const applyMembershipSchema = z.object({
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const membershipDecisionSchema = z.object({
  status: z.enum([APPLICATION_DECISIONS[1], APPLICATION_DECISIONS[2]]),
  note: z.string().trim().max(500).optional().or(z.literal('')),
});

export const assignRoleSchema = z.object({
  role: z.enum(ROLES),
  note: z.string().trim().max(300).optional().or(z.literal('')),
});

export const suspendMemberSchema = z.object({
  suspended: z.boolean(),
  reason: z.string().trim().max(300).optional().or(z.literal('')),
});

export const adminUpdateMemberSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  studentId: z.string().trim().min(2).max(32).optional(),
  departmentId: idSchema.optional(),
  academicYearId: idSchema.optional(),
  status: z.enum(USER_STATUSES).optional(),
});

export const adminMemberQuerySchema = paginationQuerySchema.extend({
  role: z.enum(ROLES).optional(),
  membership: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
  status: z.enum(USER_STATUSES).optional(),
});

export const adminApplicationQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
});

export type AdminMemberQuery = z.infer<typeof adminMemberQuerySchema>;
