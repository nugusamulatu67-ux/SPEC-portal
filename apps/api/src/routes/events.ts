import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  buildPageMeta,
  createEventSchema,
  eventOrganizerSchema,
  eventQuerySchema,
  eventRegistrationQuerySchema,
  eventUpdatePostSchema,
  markAttendanceSchema,
  updateEventSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput, toCsv } from '../lib/http';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import {
  isStaff,
  requireAuth,
  requireMember,
  requirePermission,
  requireVerified,
} from '../middleware/session';
import { uniqueSlug } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';
import { createNotification, notifyMany, notifyStaff } from '../lib/notifications';
import { ACHIEVEMENT_CODES, awardAchievement } from '../lib/achievements';
import type { AuthContext } from '../lib/auth-context';

export const eventsRouter = Router();

type EventListRow = Prisma.EventGetPayload<{
  include: { organizer: { select: { id: true; fullName: true } } };
}>;

type EventDetailRow = Prisma.EventGetPayload<{
  include: {
    organizer: { select: { id: true; fullName: true } };
    organizers: { include: { user: { select: { id: true; fullName: true } } } };
    updates: { include: { author: { select: { id: true; fullName: true } } } };
  };
}>;

async function canManageEvent(auth: AuthContext | undefined, eventId: string): Promise<boolean> {
  if (!auth || !auth.emailVerified) return false;
  if (isStaff(auth)) return true;
  if (auth.role !== 'EVENT_ORGANIZER') return false;
  const assigned = await prisma.eventOrganizer.findUnique({
    where: { eventId_userId: { eventId, userId: auth.userId } },
  });
  if (assigned) return true;
  const created = await prisma.event.findFirst({
    where: { id: eventId, organizerId: auth.userId },
  });
  return Boolean(created);
}

async function registrationCounts(eventIds: string[]) {
  if (eventIds.length === 0) return new Map<string, { registered: number; waitlisted: number }>();
  const grouped = await prisma.eventRegistration.groupBy({
    by: ['eventId', 'status'],
    where: { eventId: { in: eventIds }, status: { in: ['REGISTERED', 'WAITLISTED'] } },
    _count: { _all: true },
  });
  const map = new Map<string, { registered: number; waitlisted: number }>();
  for (const id of eventIds) map.set(id, { registered: 0, waitlisted: 0 });
  for (const row of grouped) {
    const current = map.get(row.eventId) ?? { registered: 0, waitlisted: 0 };
    if (row.status === 'REGISTERED') current.registered = row._count._all;
    if (row.status === 'WAITLISTED') current.waitlisted = row._count._all;
    map.set(row.eventId, current);
  }
  return map;
}

function serializeEvent(
  event: EventListRow | EventDetailRow,
  counts: { registered: number; waitlisted: number },
  auth: AuthContext | undefined,
  myStatus: string | null,
  canManage: boolean,
) {
  const showMeetingLink =
    canManage ||
    myStatus === 'REGISTERED' ||
    myStatus === 'WAITLISTED' ||
    (auth ? isStaff(auth) : false);
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description,
    coverImageUrl: event.coverImageUrl,
    type: event.type,
    status: event.status,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    timezone: event.timezone,
    venue: event.venue,
    meetingLink: showMeetingLink ? event.meetingLink : null,
    capacity: event.capacity,
    registrationDeadline: event.registrationDeadline?.toISOString() ?? null,
    requirements: event.requirements,
    waitlistEnabled: event.waitlistEnabled,
    organizer: event.organizer,
    registeredCount: counts.registered,
    waitlistCount: counts.waitlisted,
    spotsLeft: event.capacity === null ? null : Math.max(0, event.capacity - counts.registered),
    isRegistered: myStatus === 'REGISTERED' || myStatus === 'WAITLISTED',
    myRegistrationStatus: myStatus,
  };
}

eventsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = parseInput(eventQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const now = new Date();
    const staff = req.auth ? isStaff(req.auth) : false;

    const statusFilter: Prisma.EventWhereInput['status'] =
      staff && query.status ? query.status : { in: ['PUBLISHED', 'COMPLETED', 'CANCELLED'] };

    const viewFilter =
      query.view === 'upcoming'
        ? { endsAt: { gte: now }, status: 'PUBLISHED' as const }
        : query.view === 'past'
          ? { endsAt: { lt: now } }
          : {};

    const where = {
      status: statusFilter,
      ...viewFilter,
      ...(query.type ? { type: query.type } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
              { venue: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, events] = await Promise.all([
      prisma.event.count({ where }),
      prisma.event.findMany({
        where,
        include: { organizer: { select: { id: true, fullName: true } } },
        orderBy: { startsAt: query.view === 'past' ? 'desc' : 'asc' },
        skip,
        take,
      }),
    ]);

    const ids = events.map((event) => event.id);
    const counts = await registrationCounts(ids);
    const myRegistrations = req.auth
      ? await prisma.eventRegistration.findMany({
          where: { userId: req.auth.userId, eventId: { in: ids } },
          select: { eventId: true, status: true },
        })
      : [];
    const myMap = new Map(myRegistrations.map((row) => [row.eventId, row.status]));

    res.json({
      data: events.map((event) =>
        serializeEvent(
          event,
          counts.get(event.id) ?? { registered: 0, waitlisted: 0 },
          req.auth,
          myMap.get(event.id) ?? null,
          false,
        ),
      ),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

eventsRouter.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    const view = req.query.view === 'past' ? 'past' : 'upcoming';
    const now = new Date();
    const registrations = await prisma.eventRegistration.findMany({
      where: {
        userId: req.auth!.userId,
        status: { in: ['REGISTERED', 'WAITLISTED'] },
        event: view === 'upcoming' ? { endsAt: { gte: now } } : { endsAt: { lt: now } },
      },
      include: {
        event: {
          include: { organizer: { select: { id: true, fullName: true } } },
        },
      },
      orderBy: { event: { startsAt: view === 'upcoming' ? 'asc' : 'desc' } },
    });

    const ids = registrations.map((row) => row.eventId);
    const counts = await registrationCounts(ids);
    res.json({
      data: registrations.map((registration) => ({
        registrationStatus: registration.status,
        registeredAt: registration.registeredAt.toISOString(),
        ...serializeEvent(
          registration.event,
          counts.get(registration.eventId) ?? { registered: 0, waitlisted: 0 },
          req.auth,
          registration.status,
          false,
        ),
      })),
    });
  }),
);

eventsRouter.get(
  '/managed',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const query = parseInput(eventQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const now = new Date();
    const staff = isStaff(req.auth!);
    const scope: Prisma.EventWhereInput = staff
      ? {}
      : {
          OR: [
            { organizerId: req.auth!.userId },
            { organizers: { some: { userId: req.auth!.userId } } },
          ],
        };
    const viewFilter =
      query.view === 'upcoming'
        ? { endsAt: { gte: now } }
        : query.view === 'past'
          ? { endsAt: { lt: now } }
          : {};
    const where: Prisma.EventWhereInput = {
      ...scope,
      ...(query.status ? { status: query.status } : {}),
      ...viewFilter,
      ...(query.type ? { type: query.type } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' as const } },
              { description: { contains: query.q, mode: 'insensitive' as const } },
              { venue: { contains: query.q, mode: 'insensitive' as const } },
            ],
          }
        : {}),
    };

    const [total, events] = await Promise.all([
      prisma.event.count({ where }),
      prisma.event.findMany({
        where,
        include: { organizer: { select: { id: true, fullName: true } } },
        orderBy: { startsAt: query.view === 'past' ? 'desc' : 'asc' },
        skip,
        take,
      }),
    ]);
    const ids = events.map((event) => event.id);
    const counts = await registrationCounts(ids);
    const myRegistrations = await prisma.eventRegistration.findMany({
      where: { userId: req.auth!.userId, eventId: { in: ids } },
      select: { eventId: true, status: true },
    });
    const myMap = new Map(myRegistrations.map((row) => [row.eventId, row.status]));

    res.json({
      data: events.map((event) =>
        serializeEvent(
          event,
          counts.get(event.id) ?? { registered: 0, waitlisted: 0 },
          req.auth,
          myMap.get(event.id) ?? null,
          true,
        ),
      ),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

eventsRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({
      where: { slug: req.params.slug },
      include: {
        organizer: { select: { id: true, fullName: true } },
        organizers: { include: { user: { select: { id: true, fullName: true } } } },
        updates: {
          include: { author: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!event) throw notFound('Event not found.');

    const canManage = await canManageEvent(req.auth, event.id);
    if (event.status === 'DRAFT' && !canManage) throw notFound('Event not found.');

    const registration = req.auth
      ? await prisma.eventRegistration.findUnique({
          where: { eventId_userId: { eventId: event.id, userId: req.auth.userId } },
        })
      : null;
    const counts = (await registrationCounts([event.id])).get(event.id) ?? {
      registered: 0,
      waitlisted: 0,
    };

    res.json({
      data: {
        ...serializeEvent(event, counts, req.auth, registration?.status ?? null, canManage),
        canManage,
        organizers: event.organizers.map((row) => row.user),
        updates: event.updates.map((update) => ({
          id: update.id,
          title: update.title,
          body: update.body,
          createdAt: update.createdAt.toISOString(),
          author: update.author,
        })),
      },
    });
  }),
);

function eventWriteData(data: ReturnType<typeof createEventSchema.parse>) {
  return {
    title: data.title,
    description: data.description,
    coverImageUrl: data.coverImageUrl || null,
    type: data.type,
    startsAt: new Date(data.startsAt),
    endsAt: new Date(data.endsAt),
    timezone: data.timezone,
    venue: data.venue || null,
    meetingLink: data.meetingLink || null,
    capacity: data.capacity ?? null,
    registrationDeadline: data.registrationDeadline ? new Date(data.registrationDeadline) : null,
    requirements: data.requirements || null,
    waitlistEnabled: data.waitlistEnabled ?? true,
  };
}

async function validateOrganizerIds(userIds: string[], actorId: string) {
  const unique = Array.from(new Set(userIds.filter((id) => id !== actorId)));
  if (unique.length === 0) return [];
  const users = await prisma.user.findMany({
    where: { id: { in: unique }, status: 'ACTIVE' },
    select: { id: true },
  });
  if (users.length !== unique.length)
    throw badRequest('One or more selected organizers are invalid.', 'INVALID_ORGANIZER');
  return unique;
}

eventsRouter.post(
  '/',
  requireVerified,
  requirePermission('events:create'),
  asyncHandler(async (req, res) => {
    const data = parseInput(createEventSchema, req.body);
    const auth = req.auth!;
    const staff = isStaff(auth);

    if (data.organizerIds && data.organizerIds.length > 0 && !staff) {
      throw forbidden('Only club administrators can assign additional organizers.');
    }
    const organizerIds = staff
      ? await validateOrganizerIds(data.organizerIds ?? [], auth.userId)
      : [];
    const slug = await uniqueSlug(data.title, async (value) =>
      Boolean(await prisma.event.findUnique({ where: { slug: value } })),
    );

    const event = await prisma.event.create({
      data: {
        ...eventWriteData(data),
        slug,
        status: data.status ?? 'DRAFT',
        organizerId: auth.userId,
        organizers: {
          create: organizerIds.map((userId) => ({ userId })),
        },
      },
    });

    await writeAudit(prisma, {
      actorId: auth.userId,
      action: 'event.created',
      targetType: 'Event',
      targetId: event.id,
      metadata: { title: event.title, status: event.status },
      req,
    });
    if (!staff) {
      await notifyStaff(
        prisma,
        {
          type: 'EVENT',
          title: 'Event created by organizer',
          body: `${auth.fullName} created “${event.title}”.`,
          link: '/admin/events',
        },
        auth.userId,
      );
    }

    const created = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: {
        organizer: { select: { id: true, fullName: true } },
        organizers: { include: { user: { select: { id: true, fullName: true } } } },
        updates: { include: { author: { select: { id: true, fullName: true } } } },
      },
    });
    res.status(201).json({
      data: {
        ...serializeEvent(created, { registered: 0, waitlisted: 0 }, auth, null, true),
        canManage: true,
        organizers: created.organizers.map((row) => row.user),
        updates: [],
      },
    });
  }),
);

eventsRouter.patch(
  '/:id',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({
      where: { id: req.params.id },
      include: { organizers: true },
    });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot manage this event.');

    const data = parseInput(updateEventSchema, req.body);
    const staff = isStaff(req.auth!);
    if (data.organizerIds && !staff)
      throw forbidden('Only club administrators can assign organizers.');

    const startsAt = data.startsAt ? new Date(data.startsAt) : event.startsAt;
    const endsAt = data.endsAt ? new Date(data.endsAt) : event.endsAt;
    if (endsAt <= startsAt) throw badRequest('Event must end after it starts.', 'INVALID_DATES');
    const deadline =
      data.registrationDeadline !== undefined
        ? data.registrationDeadline
          ? new Date(data.registrationDeadline)
          : null
        : event.registrationDeadline;
    if (deadline && deadline.getTime() > startsAt.getTime()) {
      throw badRequest('Registration must close before the event starts.', 'INVALID_DEADLINE');
    }

    const organizerIds = data.organizerIds
      ? await validateOrganizerIds(data.organizerIds, event.organizerId)
      : null;

    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: event.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.coverImageUrl !== undefined
            ? { coverImageUrl: data.coverImageUrl || null }
            : {}),
          ...(data.type !== undefined ? { type: data.type } : {}),
          ...(data.startsAt !== undefined ? { startsAt } : {}),
          ...(data.endsAt !== undefined ? { endsAt } : {}),
          ...(data.timezone !== undefined ? { timezone: data.timezone } : {}),
          ...(data.venue !== undefined ? { venue: data.venue || null } : {}),
          ...(data.meetingLink !== undefined ? { meetingLink: data.meetingLink || null } : {}),
          ...(data.capacity !== undefined ? { capacity: data.capacity ?? null } : {}),
          ...(data.registrationDeadline !== undefined ? { registrationDeadline: deadline } : {}),
          ...(data.requirements !== undefined ? { requirements: data.requirements || null } : {}),
          ...(data.status !== undefined ? { status: data.status } : {}),
          ...(data.waitlistEnabled !== undefined ? { waitlistEnabled: data.waitlistEnabled } : {}),
        },
      });

      if (organizerIds !== null) {
        await tx.eventOrganizer.deleteMany({ where: { eventId: event.id } });
        if (organizerIds.length > 0) {
          await tx.eventOrganizer.createMany({
            data: organizerIds.map((userId) => ({ eventId: event.id, userId })),
          });
        }
      }

      if (data.status === 'CANCELLED' && event.status !== 'CANCELLED') {
        const registrations = await tx.eventRegistration.findMany({
          where: { eventId: event.id, status: { in: ['REGISTERED', 'WAITLISTED'] } },
          select: { userId: true },
        });
        await notifyMany(
          tx,
          registrations.map((row) => row.userId),
          {
            type: 'EVENT',
            title: 'Event cancelled',
            body: `“${data.title ?? event.title}” has been cancelled.`,
            link: `/events/${event.slug}`,
          },
        );
      }

      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'event.updated',
        targetType: 'Event',
        targetId: event.id,
        metadata: { fields: Object.keys(data) },
        req,
      });
    });

    const updated = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      include: {
        organizer: { select: { id: true, fullName: true } },
        organizers: { include: { user: { select: { id: true, fullName: true } } } },
        updates: {
          include: { author: { select: { id: true, fullName: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    const counts = (await registrationCounts([event.id])).get(event.id) ?? {
      registered: 0,
      waitlisted: 0,
    };
    res.json({
      data: {
        ...serializeEvent(updated, counts, req.auth, null, true),
        canManage: true,
        organizers: updated.organizers.map((row) => row.user),
        updates: updated.updates.map((update) => ({
          id: update.id,
          title: update.title,
          body: update.body,
          createdAt: update.createdAt.toISOString(),
          author: update.author,
        })),
      },
    });
  }),
);

eventsRouter.delete(
  '/:id',
  requireVerified,
  requirePermission('events:manage'),
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    await prisma.event.delete({ where: { id: event.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'event.deleted',
      targetType: 'Event',
      targetId: event.id,
      metadata: { title: event.title },
      req,
    });
    res.json({ data: { message: 'Event deleted.' } });
  }),
);

eventsRouter.post(
  '/:id/register',
  requireMember,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (event.status !== 'PUBLISHED')
      throw conflict('Registration is not open for this event.', 'EVENT_NOT_OPEN');
    const userId = req.auth!.userId;

    let status: 'REGISTERED' | 'WAITLISTED';
    try {
      status = await prisma.$transaction(
        async (tx) => {
          const fresh = await tx.event.findUnique({ where: { id: event.id } });
          if (!fresh || fresh.status !== 'PUBLISHED') {
            throw conflict('Registration is not open for this event.', 'EVENT_NOT_OPEN');
          }
          const now = new Date();
          if (now.getTime() >= fresh.startsAt.getTime()) {
            throw conflict('This event has already started.', 'EVENT_STARTED');
          }
          if (fresh.registrationDeadline && now.getTime() > fresh.registrationDeadline.getTime()) {
            throw conflict('The registration deadline has passed.', 'REGISTRATION_CLOSED');
          }

          const existing = await tx.eventRegistration.findUnique({
            where: { eventId_userId: { eventId: fresh.id, userId } },
          });
          if (existing && (existing.status === 'REGISTERED' || existing.status === 'WAITLISTED')) {
            throw conflict('You are already registered for this event.', 'ALREADY_REGISTERED');
          }

          const registeredCount = await tx.eventRegistration.count({
            where: { eventId: fresh.id, status: 'REGISTERED' },
          });
          const isFull = fresh.capacity !== null && registeredCount >= fresh.capacity;
          if (isFull && !fresh.waitlistEnabled) {
            throw conflict('This event is full.', 'EVENT_FULL');
          }
          const nextStatus: 'REGISTERED' | 'WAITLISTED' = isFull ? 'WAITLISTED' : 'REGISTERED';

          if (existing) {
            await tx.eventRegistration.update({
              where: { id: existing.id },
              data: { status: nextStatus, registeredAt: now, cancelledAt: null },
            });
          } else {
            await tx.eventRegistration.create({
              data: { eventId: fresh.id, userId, status: nextStatus },
            });
          }
          await createNotification(tx, {
            userId,
            type: 'EVENT',
            title:
              nextStatus === 'WAITLISTED'
                ? 'Added to the event waitlist'
                : 'Event registration confirmed',
            body:
              nextStatus === 'WAITLISTED'
                ? `“${fresh.title}” is full, so you were added to the waitlist. We will notify you if a place opens.`
                : `You are registered for “${fresh.title}”.`,
            link: `/events/${fresh.slug}`,
          });
          return nextStatus;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
        throw conflict(
          'Registration demand is high right now. Please try again.',
          'REGISTRATION_CONFLICT',
        );
      }
      throw error;
    }

    res.status(201).json({
      data: {
        status,
        message:
          status === 'WAITLISTED'
            ? 'The event is full; you were added to the waitlist.'
            : 'Registration confirmed.',
      },
    });
  }),
);

eventsRouter.delete(
  '/:id/register',
  requireMember,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (new Date().getTime() >= event.startsAt.getTime()) {
      throw conflict(
        'Registration can no longer be cancelled because the event has started.',
        'EVENT_STARTED',
      );
    }
    const userId = req.auth!.userId;
    const registration = await prisma.eventRegistration.findUnique({
      where: { eventId_userId: { eventId: event.id, userId } },
    });
    if (!registration || registration.status === 'CANCELLED') {
      throw conflict('You are not registered for this event.', 'NOT_REGISTERED');
    }

    let promotedUserId: string | null = null;
    await prisma.$transaction(async (tx) => {
      await tx.eventRegistration.update({
        where: { id: registration.id },
        data: { status: 'CANCELLED', cancelledAt: new Date() },
      });
      if (registration.status === 'REGISTERED' && event.waitlistEnabled) {
        const next = await tx.eventRegistration.findFirst({
          where: { eventId: event.id, status: 'WAITLISTED' },
          orderBy: { registeredAt: 'asc' },
        });
        if (next) {
          await tx.eventRegistration.update({
            where: { id: next.id },
            data: { status: 'REGISTERED' },
          });
          promotedUserId = next.userId;
          await createNotification(tx, {
            userId: next.userId,
            type: 'EVENT',
            title: 'You are off the waitlist',
            body: `A place opened for “${event.title}”. You are now registered.`,
            link: `/events/${event.slug}`,
          });
        }
      }
    });

    res.json({
      data: { message: 'Registration cancelled.', promotedFromWaitlist: Boolean(promotedUserId) },
    });
  }),
);

eventsRouter.get(
  '/:id/registrations',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot view registrations for this event.');

    const query = parseInput(eventRegistrationQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const where = {
      eventId: event.id,
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            user: {
              OR: [
                { fullName: { contains: query.q, mode: 'insensitive' as const } },
                { email: { contains: query.q, mode: 'insensitive' as const } },
                {
                  profile: {
                    is: { studentId: { contains: query.q, mode: 'insensitive' as const } },
                  },
                },
              ],
            },
          }
        : {}),
    };

    const [total, registrations, attendance] = await Promise.all([
      prisma.eventRegistration.count({ where }),
      prisma.eventRegistration.findMany({
        where,
        orderBy: { registeredAt: 'asc' },
        skip,
        take,
        include: {
          user: {
            include: { profile: { include: { department: true, academicYear: true } } },
          },
        },
      }),
      prisma.eventAttendance.findMany({ where: { eventId: event.id }, select: { userId: true } }),
    ]);
    const attended = new Set(attendance.map((row) => row.userId));

    res.json({
      data: registrations.map((registration) => ({
        id: registration.id,
        status: registration.status,
        registeredAt: registration.registeredAt.toISOString(),
        attended: attended.has(registration.userId),
        user: {
          id: registration.user.id,
          fullName: registration.user.fullName,
          email: registration.user.email,
          studentId: registration.user.profile?.studentId ?? null,
          department: registration.user.profile?.department?.name ?? null,
          academicYear: registration.user.profile?.academicYear?.label ?? null,
        },
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

eventsRouter.get(
  '/:id/registrations/export',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot export registrations for this event.');

    const registrations = await prisma.eventRegistration.findMany({
      where: { eventId: event.id },
      orderBy: { registeredAt: 'asc' },
      include: {
        user: { include: { profile: { include: { department: true, academicYear: true } } } },
      },
    });
    const attendance = await prisma.eventAttendance.findMany({
      where: { eventId: event.id },
      select: { userId: true },
    });
    const attended = new Set(attendance.map((row) => row.userId));

    const csv = toCsv(
      [
        'Name',
        'Email',
        'Student ID',
        'Department',
        'Academic year',
        'Registration status',
        'Registered at',
        'Attended',
      ],
      registrations.map((registration) => [
        registration.user.fullName,
        registration.user.email,
        registration.user.profile?.studentId ?? '',
        registration.user.profile?.department?.name ?? '',
        registration.user.profile?.academicYear?.label ?? '',
        registration.status,
        registration.registeredAt.toISOString(),
        attended.has(registration.userId) ? 'yes' : 'no',
      ]),
    );

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'event.registrations_exported',
      targetType: 'Event',
      targetId: event.id,
      req,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="event-${event.slug}-registrations.csv"`,
    );
    res.send(csv);
  }),
);

eventsRouter.post(
  '/:id/attendance',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot record attendance for this event.');

    const { userIds } = parseInput(markAttendanceSchema, req.body);
    const uniqueIds = Array.from(new Set(userIds));
    const registered = await prisma.eventRegistration.findMany({
      where: { eventId: event.id, userId: { in: uniqueIds }, status: 'REGISTERED' },
      select: { userId: true },
    });
    if (registered.length !== uniqueIds.length) {
      throw badRequest(
        'All selected users must have an active registration for this event.',
        'NOT_REGISTERED',
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.eventAttendance.createMany({
        data: uniqueIds.map((userId) => ({
          eventId: event.id,
          userId,
          markedById: req.auth!.userId,
        })),
        skipDuplicates: true,
      });
      for (const userId of uniqueIds) {
        await awardAchievement(
          tx,
          userId,
          ACHIEVEMENT_CODES.FIRST_EVENT,
          `Attended ${event.title}`,
        );
        if (event.type === 'WORKSHOP' || event.type === 'TRAINING') {
          await awardAchievement(tx, userId, ACHIEVEMENT_CODES.WORKSHOP, event.title);
        }
        if (event.type === 'HACKATHON') {
          await awardAchievement(tx, userId, ACHIEVEMENT_CODES.HACKATHON, event.title);
        }
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'event.attendance_recorded',
        targetType: 'Event',
        targetId: event.id,
        metadata: { count: uniqueIds.length },
        req,
      });
    });

    res.json({ data: { message: 'Attendance recorded.', count: uniqueIds.length } });
  }),
);

eventsRouter.delete(
  '/:id/attendance/:userId',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot change attendance for this event.');

    await prisma.eventAttendance.deleteMany({
      where: { eventId: event.id, userId: req.params.userId },
    });
    res.json({ data: { message: 'Attendance removed.' } });
  }),
);

eventsRouter.post(
  '/:id/updates',
  requireAuth,
  requireVerified,
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    if (!(await canManageEvent(req.auth, event.id)))
      throw forbidden('You cannot post updates for this event.');
    if (event.status === 'DRAFT')
      throw conflict('Publish the event before posting updates.', 'EVENT_DRAFT');

    const data = parseInput(eventUpdatePostSchema, req.body);
    const update = await prisma.$transaction(async (tx) => {
      const created = await tx.eventUpdate.create({
        data: { eventId: event.id, authorId: req.auth!.userId, title: data.title, body: data.body },
      });
      const registrations = await tx.eventRegistration.findMany({
        where: { eventId: event.id, status: { in: ['REGISTERED', 'WAITLISTED'] } },
        select: { userId: true },
      });
      await notifyMany(
        tx,
        registrations.map((row) => row.userId),
        {
          type: 'EVENT',
          title: `Update: ${data.title}`,
          body: `New information about “${event.title}”.`,
          link: `/events/${event.slug}`,
        },
      );
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'event.update_posted',
        targetType: 'Event',
        targetId: event.id,
        metadata: { title: data.title },
        req,
      });
      return created;
    });

    res.status(201).json({
      data: {
        id: update.id,
        title: update.title,
        body: update.body,
        createdAt: update.createdAt.toISOString(),
        author: { id: req.auth!.userId, fullName: req.auth!.fullName },
      },
    });
  }),
);

eventsRouter.patch(
  '/:id/organizers',
  requireVerified,
  requirePermission('events:manage'),
  asyncHandler(async (req, res) => {
    const event = await prisma.event.findUnique({ where: { id: req.params.id } });
    if (!event) throw notFound('Event not found.');
    const { userIds } = parseInput(eventOrganizerSchema, req.body);
    const organizerIds = await validateOrganizerIds(userIds, event.organizerId);

    await prisma.$transaction(async (tx) => {
      await tx.eventOrganizer.deleteMany({ where: { eventId: event.id } });
      if (organizerIds.length > 0) {
        await tx.eventOrganizer.createMany({
          data: organizerIds.map((userId) => ({ eventId: event.id, userId })),
        });
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'event.organizers_updated',
        targetType: 'Event',
        targetId: event.id,
        metadata: { organizerIds },
        req,
      });
    });

    res.json({ data: { message: 'Organizers updated.' } });
  }),
);
