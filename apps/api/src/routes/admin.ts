import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { auditQuerySchema, buildPageMeta, hasPermission, reportRangeSchema } from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput, toCsv } from '../lib/http';
import { requirePermission } from '../middleware/session';

export const adminRouter = Router();

function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthKeys(months: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let offset = months - 1; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    keys.push(monthKey(date));
  }
  return keys;
}

function bucketByMonth(rows: { date: Date }[], months: number): { month: string; count: number }[] {
  const keys = monthKeys(months);
  const counts = new Map(keys.map((key) => [key, 0]));
  for (const row of rows) {
    const key = monthKey(row.date);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return keys.map((month) => ({ month, count: counts.get(month) ?? 0 }));
}

adminRouter.get(
  '/overview',
  requirePermission('reports:view'),
  asyncHandler(async (req, res) => {
    const now = new Date();
    const months = 6;
    const canViewAudit = hasPermission(req.auth!.role, 'audit:view');
    const rangeStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (months - 1), 1),
    );

    const [
      approvedMembers,
      totalMembers,
      suspendedMembers,
      pendingApplications,
      activeProjects,
      completedProjects,
      upcomingEvents,
      upcomingRegistrations,
      publishedResources,
      openReports,
      newContactMessages,
      certificatesIssued,
      recentAudit,
      newUsers,
      newRegistrations,
      eventTypeGroups,
      projectStatusGroups,
    ] = await Promise.all([
      prisma.user.count({ where: { membershipStatus: 'APPROVED', status: 'ACTIVE' } }),
      prisma.user.count(),
      prisma.user.count({ where: { status: 'SUSPENDED' } }),
      prisma.membershipApplication.count({ where: { status: 'PENDING' } }),
      prisma.project.count({ where: { status: { in: ['RECRUITING', 'IN_PROGRESS'] } } }),
      prisma.project.count({ where: { status: 'COMPLETED' } }),
      prisma.event.count({ where: { status: 'PUBLISHED', startsAt: { gte: now } } }),
      prisma.eventRegistration.count({
        where: {
          status: { in: ['REGISTERED', 'WAITLISTED'] },
          event: { startsAt: { gte: now }, status: 'PUBLISHED' },
        },
      }),
      prisma.learningResource.count({ where: { published: true } }),
      prisma.contentReport.count({ where: { status: 'OPEN' } }),
      prisma.contactMessage.count({ where: { status: 'NEW' } }),
      prisma.certificate.count({ where: { revokedAt: null } }),
      canViewAudit
        ? prisma.auditLog.findMany({
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: { actor: { select: { id: true, fullName: true, role: true } } },
          })
        : Promise.resolve([]),
      prisma.user.findMany({
        where: { createdAt: { gte: rangeStart } },
        select: { createdAt: true },
      }),
      prisma.eventRegistration.findMany({
        where: { registeredAt: { gte: rangeStart } },
        select: { registeredAt: true },
      }),
      prisma.event.groupBy({ by: ['type'], _count: { _all: true } }),
      prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    res.json({
      data: {
        summary: {
          approvedMembers,
          totalMembers,
          suspendedMembers,
          pendingApplications,
          activeProjects,
          completedProjects,
          upcomingEvents,
          upcomingRegistrations,
          publishedResources,
          openReports,
          newContactMessages,
          certificatesIssued,
        },
        charts: {
          memberSignups: bucketByMonth(
            newUsers.map((user) => ({ date: user.createdAt })),
            months,
          ),
          eventRegistrations: bucketByMonth(
            newRegistrations.map((row) => ({ date: row.registeredAt })),
            months,
          ),
          projectsByStatus: projectStatusGroups.map((group) => ({
            status: group.status,
            count: group._count._all,
          })),
          eventsByType: eventTypeGroups.map((group) => ({
            type: group.type,
            count: group._count._all,
          })),
        },
        recentActivity: recentAudit.map((entry) => ({
          id: entry.id,
          action: entry.action,
          targetType: entry.targetType,
          targetId: entry.targetId,
          createdAt: entry.createdAt.toISOString(),
          actor: entry.actor,
        })),
      },
    });
  }),
);

adminRouter.get(
  '/audit',
  requirePermission('audit:view'),
  asyncHandler(async (req, res) => {
    const query = parseInput(auditQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.AuditLogWhereInput = {
      ...(query.action ? { action: { contains: query.action, mode: 'insensitive' } } : {}),
      ...(query.q
        ? {
            OR: [
              { targetType: { contains: query.q, mode: 'insensitive' } },
              { action: { contains: query.q, mode: 'insensitive' } },
              { actor: { fullName: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, entries] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: entries.map((entry) => ({
        id: entry.id,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        metadata: entry.metadata,
        createdAt: entry.createdAt.toISOString(),
        actor: entry.actor,
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminRouter.get(
  '/reports',
  requirePermission('reports:view'),
  asyncHandler(async (req, res) => {
    const { months } = parseInput(reportRangeSchema, req.query);
    const rangeStart = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - (months - 1), 1),
    );

    const [
      newUsers,
      newRegistrations,
      completedEvents,
      completedProjects,
      acceptedSubmissions,
      lessonCompletions,
      certificatesIssued,
      projectStatusGroups,
      submissionStatusGroups,
      eventTypeGroups,
      trackDifficultyGroups,
    ] = await Promise.all([
      prisma.user.findMany({
        where: { createdAt: { gte: rangeStart } },
        select: { createdAt: true },
      }),
      prisma.eventRegistration.findMany({
        where: { registeredAt: { gte: rangeStart } },
        select: { registeredAt: true },
      }),
      prisma.event.findMany({ where: { status: 'COMPLETED' }, select: { startsAt: true } }),
      prisma.project.findMany({
        where: { completedAt: { gte: rangeStart } },
        select: { completedAt: true },
      }),
      prisma.challengeSubmission.findMany({
        where: { submittedAt: { gte: rangeStart }, status: 'ACCEPTED' },
        select: { submittedAt: true },
      }),
      prisma.lessonProgress.findMany({
        where: { completedAt: { not: null, gte: rangeStart } },
        select: { completedAt: true },
      }),
      prisma.certificate.count({ where: { revokedAt: null } }),
      prisma.project.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.challengeSubmission.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.event.groupBy({ by: ['type'], _count: { _all: true } }),
      prisma.learningTrack.groupBy({ by: ['difficulty'], _count: { _all: true } }),
    ]);

    res.json({
      data: {
        months,
        series: {
          memberSignups: bucketByMonth(
            newUsers.map((row) => ({ date: row.createdAt })),
            months,
          ),
          eventRegistrations: bucketByMonth(
            newRegistrations.map((row) => ({ date: row.registeredAt })),
            months,
          ),
          eventsCompleted: bucketByMonth(
            completedEvents.map((row) => ({ date: row.startsAt })),
            months,
          ),
          projectsCompleted: bucketByMonth(
            completedProjects
              .filter((project) => project.completedAt)
              .map((project) => ({ date: project.completedAt as Date })),
            months,
          ),
          acceptedSubmissions: bucketByMonth(
            acceptedSubmissions.map((row) => ({ date: row.submittedAt })),
            months,
          ),
          lessonsCompleted: bucketByMonth(
            lessonCompletions
              .filter((row) => row.completedAt)
              .map((row) => ({ date: row.completedAt as Date })),
            months,
          ),
        },
        distributions: {
          projectsByStatus: projectStatusGroups.map((group) => ({
            label: group.status,
            count: group._count._all,
          })),
          submissionsByStatus: submissionStatusGroups.map((group) => ({
            label: group.status,
            count: group._count._all,
          })),
          eventsByType: eventTypeGroups.map((group) => ({
            label: group.type,
            count: group._count._all,
          })),
          tracksByDifficulty: trackDifficultyGroups.map((group) => ({
            label: group.difficulty,
            count: group._count._all,
          })),
        },
        totals: { certificatesIssued },
      },
    });
  }),
);

adminRouter.get(
  '/reports/export',
  requirePermission('reports:view'),
  asyncHandler(async (req, res) => {
    const type = String(req.query.type ?? 'members');

    let csv = '';
    let filename = 'report.csv';

    if (type === 'members') {
      const members = await prisma.user.findMany({
        where: {},
        include: {
          profile: {
            include: {
              department: { select: { name: true } },
              academicYear: { select: { label: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });
      csv = toCsv(
        [
          'Name',
          'Email',
          'Role',
          'Membership',
          'Status',
          'Student ID',
          'Department',
          'Academic year',
          'Joined',
        ],
        members.map((member) => [
          member.fullName,
          member.email,
          member.role,
          member.membershipStatus,
          member.status,
          member.profile?.studentId ?? '',
          member.profile?.department.name ?? '',
          member.profile?.academicYear.label ?? '',
          member.createdAt.toISOString(),
        ]),
      );
      filename = 'spec-members.csv';
    } else if (type === 'events') {
      const events = await prisma.event.findMany({
        include: {
          organizer: { select: { fullName: true } },
          _count: { select: { registrations: true, attendances: true } },
        },
        orderBy: { startsAt: 'desc' },
      });
      csv = toCsv(
        [
          'Title',
          'Type',
          'Status',
          'Starts at',
          'Venue',
          'Organizer',
          'Capacity',
          'Registrations',
          'Attendances',
        ],
        events.map((event) => [
          event.title,
          event.type,
          event.status,
          event.startsAt.toISOString(),
          event.venue ?? '',
          event.organizer.fullName,
          event.capacity ?? 'unlimited',
          event._count.registrations,
          event._count.attendances,
        ]),
      );
      filename = 'spec-events.csv';
    } else if (type === 'projects') {
      const projects = await prisma.project.findMany({
        include: { leader: { select: { fullName: true } }, _count: { select: { members: true } } },
        orderBy: { updatedAt: 'desc' },
      });
      csv = toCsv(
        [
          'Title',
          'Status',
          'Visibility',
          'Leader',
          'Technologies',
          'Team size',
          'Created',
          'Updated',
        ],
        projects.map((project) => [
          project.title,
          project.status,
          project.visibility,
          project.leader.fullName,
          project.technologies.join('; '),
          project._count.members,
          project.createdAt.toISOString(),
          project.updatedAt.toISOString(),
        ]),
      );
      filename = 'spec-projects.csv';
    } else if (type === 'challenges') {
      const submissions = await prisma.challengeSubmission.findMany({
        include: {
          user: { select: { fullName: true } },
          challenge: { select: { title: true, points: true } },
          review: { select: { score: true } },
        },
        orderBy: { submittedAt: 'desc' },
      });
      csv = toCsv(
        ['Member', 'Challenge', 'Status', 'Score', 'Points available', 'Submitted at'],
        submissions.map((submission) => [
          submission.user.fullName,
          submission.challenge.title,
          submission.status,
          submission.review?.score ?? '',
          submission.challenge.points,
          submission.submittedAt.toISOString(),
        ]),
      );
      filename = 'spec-challenge-submissions.csv';
    } else {
      res.status(400).json({ error: { code: 'INVALID_EXPORT', message: 'Unknown report type.' } });
      return;
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  }),
);
