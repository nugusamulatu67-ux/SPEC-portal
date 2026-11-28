import { z } from 'zod';
import { EXPERIENCE_LEVELS, PROFILE_VISIBILITIES } from '../enums';
import { emailSchema, idSchema, optionalUrlSchema, passwordSchema } from './common';

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(80),
    email: emailSchema,
    studentId: z
      .string()
      .trim()
      .min(2, 'Enter your student ID')
      .max(32)
      .regex(/^[A-Za-z0-9/-]+$/, 'Student ID may only contain letters, numbers, / and -'),
    departmentId: idSchema,
    academicYearId: idSchema,
    programmingInterests: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
    experienceLevel: z.enum(EXPERIENCE_LEVELS),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(128),
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const verifyEmailSchema = z.object({ token: z.string().min(20).max(200) });

export const resendVerificationSchema = z.object({ email: emailSchema });

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(80).optional(),
  bio: z.string().trim().max(1000).optional().or(z.literal('')),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  githubUrl: optionalUrlSchema,
  linkedinUrl: optionalUrlSchema,
  portfolioUrl: optionalUrlSchema,
  avatarUrl: optionalUrlSchema,
  visibility: z.enum(PROFILE_VISIBILITIES).optional(),
  academicYearId: idSchema.optional(),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
});

export const notificationReadSchema = z.object({
  ids: z.array(idSchema).max(200).optional(),
  all: z.boolean().optional(),
});

export const uploadQuerySchema = z.object({
  purpose: z
    .enum(['avatar', 'project-cover', 'event-cover', 'leader-photo', 'resource'])
    .default('avatar'),
});
