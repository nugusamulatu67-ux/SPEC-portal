import { Router } from 'express';
import { Prisma } from '@prisma/client';
import type { Role } from '@spec/shared';
import {
  announcementQuerySchema,
  buildPageMeta,
  certificateQuerySchema,
  contactQuerySchema,
  contactSchema,
  contactStatusSchema,
  createAnnouncementSchema,
  defaultSettings,
  issueCertificateSchema,
  leadershipSchema,
  leadershipUpdateSchema,
  SETTING_KEYS,
  settingsUpdateSchema,
  updateAnnouncementSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getClientMeta, getPageParams, parseInput } from '../lib/http';
import { conflict, notFound } from '../lib/errors';
import { requireMember, requirePermission } from '../middleware/session';
import { contactLimiter } from '../middleware/rate-limit';
import { getSettingsMap } from '../lib/settings';
import { hashIp } from '../lib/auth';
import { generateCertificateCode } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';
import { notifyMany, notifyStaff } from '../lib/notifications';

export const publicRouter = Router();
export const announcementsRouter = Router();
export const certificatesRouter = Router();
export const adminContentRouter = Router();

const announcementAuthor = { id: true, fullName: true } satisfies Prisma.UserSelect;

function serializeAnnouncement(
  announcement: Prisma.AnnouncementGetPayload<{
    include: { author: { select: typeof announcementAuthor } };
  }>,
) {
  return {
    id: announcement.id,
    title: announcement.title,
    body: announcement.body,
    visibility: announcement.visibility,
    roles: announcement.roles,
    pinned: announcement.pinned,
    publishedAt: announcement.publishedAt?.toISOString() ?? null,
    createdAt: announcement.createdAt.toISOString(),
    author: announcement.author,
  };
}

/* ------------------------------------------------------------------ */
/* Public site                                                         */
/* ------------------------------------------------------------------ */

publicRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await getSettingsMap();
    res.json({
      data: Object.fromEntries(
        SETTING_KEYS.map((key) => [key, settings[key] ?? defaultSettings()[key] ?? '']),
      ),
    });
  }),
);

publicRouter.get(
  '/options',
  asyncHandler(async (_req, res) => {
    const [departments, academicYears, learningCategories] = await Promise.all([
      prisma.department.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, code: true },
      }),
      prisma.academicYear.findMany({
        where: { active: true },
        orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
        select: { id: true, label: true },
      }),
      prisma.learningCategory.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: { id: true, name: true, slug: true },
      }),
    ]);
    res.json({ data: { departments, academicYears, learningCategories } });
  }),
);

publicRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const [members, completedProjects, eventsOrganized, activePrograms] = await Promise.all([
      prisma.user.count({ where: { membershipStatus: 'APPROVED', status: 'ACTIVE' } }),
      prisma.project.count({ where: { status: 'COMPLETED' } }),
      prisma.event.count({ where: { status: 'COMPLETED' } }),
      prisma.learningTrack.count({ where: { published: true } }),
    ]);

    res.json({
      data: {
        members,
        completedProjects,
        eventsOrganized,
        activePrograms,
        generatedAt: new Date().toISOString(),
      },
    });
  }),
);

publicRouter.get(
  '/leadership',
  asyncHandler(async (_req, res) => {
    const leaders = await prisma.leadershipProfile.findMany({
      where: { published: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({
      data: leaders.map((leader) => ({
        id: leader.id,
        name: leader.name,
        position: leader.position,
        photoUrl: leader.photoUrl,
        bio: leader.bio,
        skills: leader.skills,
        githubUrl: leader.githubUrl,
        linkedinUrl: leader.linkedinUrl,
      })),
    });
  }),
);

publicRouter.get(
  '/announcements',
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const announcements = await prisma.announcement.findMany({
      where: { visibility: 'PUBLIC', publishedAt: { not: null, lte: now } },
      include: { author: { select: announcementAuthor } },
      orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
      take: 6,
    });
    res.json({ data: announcements.map(serializeAnnouncement) });
  }),
);

publicRouter.post(
  '/contact',
  contactLimiter,
  asyncHandler(async (req, res) => {
    const data = parseInput(contactSchema, req.body);

    if (data.website && data.website.length > 0) {
      // Honeypot field: silently accept so bots do not adapt.
      return res
        .status(201)
        .json({ data: { message: 'Thank you. Your message has been received.' } });
    }

    const meta = getClientMeta(req);
    const message = await prisma.$transaction(async (tx) => {
      const created = await tx.contactMessage.create({
        data: {
          name: data.name,
          email: data.email,
          subject: data.subject,
          message: data.message,
          ipHash: hashIp(meta.ip),
        },
      });
      await notifyStaff(tx, {
        type: 'SYSTEM',
        title: 'New contact message',
        body: `${data.name} sent a message: “${data.subject}”.`,
        link: '/admin/contact',
      });
      return created;
    });

    res.status(201).json({
      data: { id: message.id, message: 'Thank you. Your message has been received.' },
    });
  }),
);

publicRouter.get(
  '/certificates/:code',
  asyncHandler(async (req, res) => {
    const code = req.params.code.trim().toUpperCase();
    const certificate = await prisma.certificate.findUnique({ where: { code } });
    if (!certificate) {
      throw notFound('No certificate matches that verification code.');
    }

    const revoked = certificate.revokedAt !== null;
    res.json({
      data: {
        valid: !revoked,
        code: certificate.code,
        recipientName: revoked ? null : certificate.recipientName,
        activity: certificate.activity,
        issuedAt: certificate.issuedAt.toISOString(),
        issuerName: certificate.issuerName,
        issuerRole: certificate.issuerRole,
        revokedAt: certificate.revokedAt?.toISOString() ?? null,
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Member announcements and certificates                               */
/* ------------------------------------------------------------------ */

announcementsRouter.get(
  '/',
  requireMember,
  asyncHandler(async (req, res) => {
    const now = new Date();
    const announcements = await prisma.announcement.findMany({
      where: {
        publishedAt: { not: null, lte: now },
        OR: [
          { visibility: 'PUBLIC' },
          { visibility: 'MEMBERS' },
          { visibility: 'ROLES', roles: { has: req.auth!.role } },
        ],
      },
      include: { author: { select: announcementAuthor } },
      orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
      take: 30,
    });
    res.json({ data: announcements.map(serializeAnnouncement) });
  }),
);

certificatesRouter.get(
  '/me',
  requireMember,
  asyncHandler(async (req, res) => {
    const certificates = await prisma.certificate.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { issuedAt: 'desc' },
    });
    res.json({
      data: certificates.map((certificate) => ({
        id: certificate.id,
        code: certificate.code,
        activity: certificate.activity,
        recipientName: certificate.recipientName,
        issuedAt: certificate.issuedAt.toISOString(),
        issuerName: certificate.issuerName,
        issuerRole: certificate.issuerRole,
        revokedAt: certificate.revokedAt?.toISOString() ?? null,
      })),
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: announcements                                                */
/* ------------------------------------------------------------------ */

async function notifyAnnouncement(
  client: Prisma.TransactionClient,
  announcement: { id: string; title: string; body: string; visibility: string; roles: Role[] },
  authorId: string,
) {
  if (announcement.visibility === 'PUBLIC') return;

  const recipients =
    announcement.visibility === 'MEMBERS'
      ? await client.user.findMany({
          where: { status: 'ACTIVE', membershipStatus: 'APPROVED', id: { not: authorId } },
          select: { id: true },
        })
      : await client.user.findMany({
          where: { status: 'ACTIVE', role: { in: announcement.roles }, id: { not: authorId } },
          select: { id: true },
        });

  await notifyMany(
    client,
    recipients.map((recipient) => recipient.id),
    {
      type: 'ANNOUNCEMENT',
      title: announcement.title,
      body: announcement.body.slice(0, 180),
      link: `/app/announcements`,
    },
  );
}

adminContentRouter.get(
  '/announcements',
  requirePermission('announcements:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(announcementQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.AnnouncementWhereInput = query.q
      ? { title: { contains: query.q, mode: 'insensitive' } }
      : {};

    const [total, announcements] = await Promise.all([
      prisma.announcement.count({ where }),
      prisma.announcement.findMany({
        where,
        include: { author: { select: announcementAuthor } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: announcements.map(serializeAnnouncement),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminContentRouter.post(
  '/announcements',
  requirePermission('announcements:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(createAnnouncementSchema, req.body);

    const announcement = await prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({
        data: {
          title: data.title,
          body: data.body,
          visibility: data.visibility,
          roles: data.visibility === 'ROLES' ? data.roles : [],
          pinned: data.pinned,
          publishedAt: data.published ? new Date() : null,
          authorId: req.auth!.userId,
        },
      });
      if (data.published) {
        await notifyAnnouncement(tx, created, req.auth!.userId);
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'announcement.created',
        targetType: 'Announcement',
        targetId: created.id,
        metadata: { published: data.published },
        req,
      });
      return created;
    });

    res.status(201).json({ data: { id: announcement.id, message: 'Announcement saved.' } });
  }),
);

adminContentRouter.patch(
  '/announcements/:announcementId',
  requirePermission('announcements:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(updateAnnouncementSchema, req.body);
    const announcement = await prisma.announcement.findUnique({
      where: { id: req.params.announcementId },
    });
    if (!announcement) throw notFound('Announcement not found.');

    const becomingPublished = data.published === true && announcement.publishedAt === null;
    const visibility = data.visibility ?? announcement.visibility;
    const roles = data.roles !== undefined ? data.roles : announcement.roles;

    if (visibility === 'ROLES' && roles.length === 0) {
      throw conflict('Select at least one role for role-scoped announcements.', 'ROLES_REQUIRED');
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.announcement.update({
        where: { id: announcement.id },
        data: {
          ...(data.title !== undefined ? { title: data.title } : {}),
          ...(data.body !== undefined ? { body: data.body } : {}),
          ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
          ...(data.roles !== undefined ? { roles: visibility === 'ROLES' ? data.roles : [] } : {}),
          ...(data.pinned !== undefined ? { pinned: data.pinned } : {}),
          ...(data.published !== undefined
            ? { publishedAt: data.published ? (announcement.publishedAt ?? new Date()) : null }
            : {}),
        },
      });
      if (becomingPublished) {
        await notifyAnnouncement(tx, { ...updated, roles }, req.auth!.userId);
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'announcement.updated',
        targetType: 'Announcement',
        targetId: updated.id,
        metadata: { published: Boolean(updated.publishedAt) },
        req,
      });
    });

    res.json({ data: { message: 'Announcement updated.' } });
  }),
);

adminContentRouter.delete(
  '/announcements/:announcementId',
  requirePermission('announcements:manage'),
  asyncHandler(async (req, res) => {
    const announcement = await prisma.announcement.findUnique({
      where: { id: req.params.announcementId },
    });
    if (!announcement) throw notFound('Announcement not found.');
    await prisma.announcement.delete({ where: { id: announcement.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'announcement.deleted',
      targetType: 'Announcement',
      targetId: announcement.id,
      metadata: { title: announcement.title },
      req,
    });
    res.json({ data: { message: 'Announcement deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: leadership profiles                                          */
/* ------------------------------------------------------------------ */

adminContentRouter.get(
  '/leadership',
  requirePermission('content:manage'),
  asyncHandler(async (_req, res) => {
    const leaders = await prisma.leadershipProfile.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
    res.json({
      data: leaders.map((leader) => ({
        id: leader.id,
        userId: leader.userId,
        linkedUser: leader.user,
        name: leader.name,
        position: leader.position,
        photoUrl: leader.photoUrl,
        bio: leader.bio,
        skills: leader.skills,
        githubUrl: leader.githubUrl,
        linkedinUrl: leader.linkedinUrl,
        sortOrder: leader.sortOrder,
        published: leader.published,
      })),
    });
  }),
);

adminContentRouter.post(
  '/leadership',
  requirePermission('content:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(leadershipSchema, req.body);
    if (data.userId) {
      const user = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { id: true },
      });
      if (!user) throw conflict('Select a valid member to link.', 'INVALID_USER');
      const existing = await prisma.leadershipProfile.findUnique({
        where: { userId: data.userId },
      });
      if (existing)
        throw conflict('That member already has a leadership profile.', 'LEADER_PROFILE_EXISTS');
    }

    const leader = await prisma.leadershipProfile.create({
      data: {
        userId: data.userId ?? null,
        name: data.name,
        position: data.position,
        photoUrl: data.photoUrl ?? null,
        bio: data.bio || null,
        skills: data.skills,
        githubUrl: data.githubUrl ?? null,
        linkedinUrl: data.linkedinUrl ?? null,
        sortOrder: data.sortOrder ?? 0,
        published: data.published,
      },
    });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'leadership.created',
      targetType: 'LeadershipProfile',
      targetId: leader.id,
      metadata: { name: leader.name },
      req,
    });
    res.status(201).json({ data: { id: leader.id, message: 'Leadership profile created.' } });
  }),
);

adminContentRouter.patch(
  '/leadership/:leaderId',
  requirePermission('content:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(leadershipUpdateSchema, req.body);
    const leader = await prisma.leadershipProfile.findUnique({
      where: { id: req.params.leaderId },
    });
    if (!leader) throw notFound('Leadership profile not found.');

    if (data.userId) {
      const user = await prisma.user.findUnique({
        where: { id: data.userId },
        select: { id: true },
      });
      if (!user) throw conflict('Select a valid member to link.', 'INVALID_USER');
      const existing = await prisma.leadershipProfile.findFirst({
        where: { userId: data.userId, id: { not: leader.id } },
      });
      if (existing)
        throw conflict('That member already has a leadership profile.', 'LEADER_PROFILE_EXISTS');
    }

    await prisma.leadershipProfile.update({
      where: { id: leader.id },
      data: {
        ...(data.userId !== undefined ? { userId: data.userId ?? null } : {}),
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.position !== undefined ? { position: data.position } : {}),
        ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl ?? null } : {}),
        ...(data.bio !== undefined ? { bio: data.bio || null } : {}),
        ...(data.skills !== undefined ? { skills: data.skills } : {}),
        ...(data.githubUrl !== undefined ? { githubUrl: data.githubUrl ?? null } : {}),
        ...(data.linkedinUrl !== undefined ? { linkedinUrl: data.linkedinUrl ?? null } : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.published !== undefined ? { published: data.published } : {}),
      },
    });
    res.json({ data: { message: 'Leadership profile updated.' } });
  }),
);

adminContentRouter.delete(
  '/leadership/:leaderId',
  requirePermission('content:manage'),
  asyncHandler(async (req, res) => {
    const leader = await prisma.leadershipProfile.findUnique({
      where: { id: req.params.leaderId },
    });
    if (!leader) throw notFound('Leadership profile not found.');
    await prisma.leadershipProfile.delete({ where: { id: leader.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'leadership.deleted',
      targetType: 'LeadershipProfile',
      targetId: leader.id,
      metadata: { name: leader.name },
      req,
    });
    res.json({ data: { message: 'Leadership profile deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: site settings                                                */
/* ------------------------------------------------------------------ */

adminContentRouter.get(
  '/settings',
  requirePermission('settings:manage'),
  asyncHandler(async (_req, res) => {
    const settings = await getSettingsMap();
    res.json({
      data: Object.fromEntries(
        SETTING_KEYS.map((key) => [key, settings[key] ?? defaultSettings()[key] ?? '']),
      ),
    });
  }),
);

adminContentRouter.patch(
  '/settings',
  requirePermission('settings:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(settingsUpdateSchema, req.body);
    const entries = Object.entries(data.values);

    await prisma.$transaction(async (tx) => {
      for (const [key, value] of entries) {
        await tx.clubSetting.upsert({
          where: { key },
          create: { key, value, updatedById: req.auth!.userId },
          update: { value, updatedById: req.auth!.userId },
        });
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'settings.updated',
        targetType: 'ClubSetting',
        metadata: { keys: entries.map(([key]) => key) },
        req,
      });
    });

    const settings = await getSettingsMap();
    res.json({
      data: {
        message: 'Settings saved.',
        values: Object.fromEntries(
          SETTING_KEYS.map((key) => [key, settings[key] ?? defaultSettings()[key] ?? '']),
        ),
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: contact inbox                                                */
/* ------------------------------------------------------------------ */

adminContentRouter.get(
  '/contact',
  requirePermission('contact:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(contactQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.ContactMessageWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { subject: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, messages, newCount] = await Promise.all([
      prisma.contactMessage.count({ where }),
      prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      prisma.contactMessage.count({ where: { status: 'NEW' } }),
    ]);

    res.json({
      data: messages.map((message) => ({
        id: message.id,
        name: message.name,
        email: message.email,
        subject: message.subject,
        message: message.message,
        status: message.status,
        createdAt: message.createdAt.toISOString(),
      })),
      meta: { ...buildPageMeta(total, page, pageSize), newCount },
    });
  }),
);

adminContentRouter.patch(
  '/contact/:messageId',
  requirePermission('contact:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(contactStatusSchema, req.body);
    const message = await prisma.contactMessage.findUnique({ where: { id: req.params.messageId } });
    if (!message) throw notFound('Message not found.');
    await prisma.contactMessage.update({
      where: { id: message.id },
      data: { status: data.status },
    });
    res.json({ data: { message: 'Message updated.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin: certificates                                                 */
/* ------------------------------------------------------------------ */

adminContentRouter.get(
  '/certificates',
  requirePermission('certificates:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(certificateQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.CertificateWhereInput = query.q
      ? {
          OR: [
            { code: { contains: query.q, mode: 'insensitive' } },
            { recipientName: { contains: query.q, mode: 'insensitive' } },
            { activity: { contains: query.q, mode: 'insensitive' } },
          ],
        }
      : {};

    const [total, certificates] = await Promise.all([
      prisma.certificate.count({ where }),
      prisma.certificate.findMany({
        where,
        include: { user: { select: { id: true, fullName: true, email: true } } },
        orderBy: { issuedAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: certificates.map((certificate) => ({
        id: certificate.id,
        code: certificate.code,
        activity: certificate.activity,
        recipientName: certificate.recipientName,
        issuedAt: certificate.issuedAt.toISOString(),
        issuerName: certificate.issuerName,
        issuerRole: certificate.issuerRole,
        revokedAt: certificate.revokedAt?.toISOString() ?? null,
        user: certificate.user,
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminContentRouter.post(
  '/certificates',
  requirePermission('certificates:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(issueCertificateSchema, req.body);
    const user = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { id: true, fullName: true, membershipStatus: true, status: true },
    });
    if (!user) throw notFound('Member not found.');
    if (user.membershipStatus !== 'APPROVED' || user.status !== 'ACTIVE') {
      throw conflict(
        'Certificates can only be issued to active, approved members.',
        'MEMBER_NOT_ELIGIBLE',
      );
    }

    const settings = await getSettingsMap();
    let code = generateCertificateCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const existing = await prisma.certificate.findUnique({
        where: { code },
        select: { id: true },
      });
      if (!existing) break;
      code = generateCertificateCode();
    }

    const certificate = await prisma.$transaction(async (tx) => {
      const created = await tx.certificate.create({
        data: {
          code,
          userId: user.id,
          recipientName: data.recipientName || user.fullName,
          activity: data.activity,
          issuerName: data.issuerName || settings['certificates.issuerName'] || 'SPEC',
          issuerRole:
            data.issuerRole || settings['certificates.issuerRole'] || 'Club Administration',
          issuedById: req.auth!.userId,
        },
      });
      await tx.notification.create({
        data: {
          userId: user.id,
          type: 'CERTIFICATE',
          title: 'Certificate issued',
          body: `A certificate was issued for “${data.activity}”. Verification code: ${created.code}`,
          link: '/app/certificates',
        },
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'certificate.issued',
        targetType: 'Certificate',
        targetId: created.id,
        metadata: { code: created.code, userId: user.id },
        req,
      });
      return created;
    });

    res.status(201).json({
      data: { id: certificate.id, code: certificate.code, message: 'Certificate issued.' },
    });
  }),
);

adminContentRouter.patch(
  '/certificates/:certificateId/revoke',
  requirePermission('certificates:manage'),
  asyncHandler(async (req, res) => {
    const certificate = await prisma.certificate.findUnique({
      where: { id: req.params.certificateId },
    });
    if (!certificate) throw notFound('Certificate not found.');
    if (certificate.revokedAt) throw conflict('This certificate is already revoked.');

    await prisma.certificate.update({
      where: { id: certificate.id },
      data: { revokedAt: new Date() },
    });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'certificate.revoked',
      targetType: 'Certificate',
      targetId: certificate.id,
      metadata: { code: certificate.code },
      req,
    });
    res.json({ data: { message: 'Certificate revoked.' } });
  }),
);
