import { z } from 'zod';
import { OPPORTUNITY_CATEGORIES, OPPORTUNITY_STATUSES } from '../enums';
import { optionalIsoDateTimeSchema, paginationQuerySchema, slugSchema, urlSchema } from './common';

const opportunityBase = z.object({
  title: z.string().trim().min(3).max(160),
  slug: slugSchema.optional(),
  organization: z.string().trim().min(2).max(160),
  description: z.string().trim().min(20).max(20000),
  eligibility: z.string().trim().max(3000).optional().or(z.literal('')),
  deadline: optionalIsoDateTimeSchema,
  url: urlSchema,
  category: z.enum(OPPORTUNITY_CATEGORIES),
  status: z.enum(OPPORTUNITY_STATUSES).default('DRAFT'),
});

export const createOpportunitySchema = opportunityBase;
export const updateOpportunitySchema = opportunityBase.partial();

export const opportunityQuerySchema = paginationQuerySchema.extend({
  category: z.enum(OPPORTUNITY_CATEGORIES).optional(),
  status: z.enum(OPPORTUNITY_STATUSES).optional(),
  bookmarked: z.coerce.boolean().optional(),
});
