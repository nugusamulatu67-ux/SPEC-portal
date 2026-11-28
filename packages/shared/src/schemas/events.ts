import { z } from 'zod';
import { CLUB_TIMEZONE, EVENT_STATUSES, EVENT_TYPES } from '../enums';
import {
  idSchema,
  isoDateTimeSchema,
  optionalIsoDateTimeSchema,
  optionalUrlSchema,
  paginationQuerySchema,
  urlSchema,
} from './common';

const eventBase = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(20, 'Add a description of at least 20 characters').max(20000),
  coverImageUrl: optionalUrlSchema,
  type: z.enum(EVENT_TYPES),
  startsAt: isoDateTimeSchema,
  endsAt: isoDateTimeSchema,
  timezone: z.string().trim().min(3).max(60).default(CLUB_TIMEZONE),
  venue: z.string().trim().max(200).optional().or(z.literal('')),
  meetingLink: optionalUrlSchema,
  capacity: z.number().int().min(1).max(10000).nullable().optional(),
  registrationDeadline: optionalIsoDateTimeSchema,
  requirements: z.string().trim().max(2000).optional().or(z.literal('')),
  status: z.enum(EVENT_STATUSES).optional(),
  waitlistEnabled: z.boolean().optional(),
  organizerIds: z.array(idSchema).max(20).optional(),
});

function assertEventDates(data: {
  startsAt: string;
  endsAt: string;
  registrationDeadline?: string | null;
}) {
  const starts = Date.parse(data.startsAt);
  const ends = Date.parse(data.endsAt);
  if (ends <= starts) return false;
  if (data.registrationDeadline && Date.parse(data.registrationDeadline) > starts) return false;
  return true;
}

export const createEventSchema = eventBase.refine(assertEventDates, {
  message: 'Event must end after it starts, and registration must close before it starts',
  path: ['endsAt'],
});

export const updateEventSchema = eventBase.partial();

export const eventQuerySchema = paginationQuerySchema.extend({
  view: z.enum(['upcoming', 'past', 'all']).default('all'),
  type: z.enum(EVENT_TYPES).optional(),
  status: z.enum(EVENT_STATUSES).optional(),
});

export const eventRegistrationQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['REGISTERED', 'WAITLISTED', 'CANCELLED']).optional(),
});

export const markAttendanceSchema = z.object({
  userIds: z.array(idSchema).min(1).max(500),
});

export const eventUpdatePostSchema = z.object({
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(5).max(5000),
});

export const eventOrganizerSchema = z.object({
  userIds: z.array(idSchema).max(20),
});

export const eventSlugSchema = z.object({
  slug: z.string().trim().max(160).optional(),
});

export type EventFormValues = z.infer<typeof eventBase>;
