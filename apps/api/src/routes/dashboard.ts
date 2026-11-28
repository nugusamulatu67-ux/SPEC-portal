import { Router } from 'express';
import { prisma } from '../db';
import { asyncHandler } from '../lib/http';
import { isStaff, requireAuth } from '../middleware/session';

export const dashboardRouter = Router();

dashboardRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.auth!.userId;
    const role = req.auth!.role;
    const canReadMemberAnnouncements =
      req.auth!.membershipStatus === 'APPROVED' || isStaff(req.auth!);
    const now = new Date();

    const [
      user,
      application,
      upcomingRegistrations,
      announcements,
      projects,
      tracks,
      completedLessons,
      achievements,
      unreadNotifications,
      latestNotifications,
      resources,
      certificatesCount,
      achievementCount,
      eventRegistrationsCount,
      activeProjectCount,
    ] = await Promise.all([
      prisma.user.findUniqueOrThrow({
        where: { id: userId },
        include: { profile: { include: { department: true, academicYear: true } } },
      }),
      prisma.membershipApplication.findFirst({
        where: { userId },
        orderBy: { submittedAt: 'desc' },
      }),
      prisma.eventRegistration.findMany({
        where: {
          userId,
          status: { in: ['REGISTERED', 'WAITLISTED'] },
          event: { status: 'PUBLISHED', startsAt: { gte: now } },
        },
        include: { event: true },
        orderBy: { event: { startsAt: 'asc' } },
        take: 4,
      }),
      prisma.announcement.findMany({
        where: {
          publishedAt: { not: null, lte: now },
          OR: canReadMemberAnnouncements
            ? [
                { visibility: 'PUBLIC' },
                { visibility: 'MEMBERS' },
                { visibility: 'ROLES', roles: { has: role } },
              ]
            : [{ visibility: 'PUBLIC' }],
        },
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }],
        take: 3,
      }),
      prisma.project.findMany({
        where: {
          status: { in: ['RECRUITING', 'IN_PROGRESS'] },
          OR: [{ leaderId: userId }, { members: { some: { userId } } }],
        },
        include: {
          leader: { select: { id: true, fullName: true } },
          _count: { select: { members: true } },
        },
        orderBy: { updatedAt: 'desc' },
        take: 4,
      }),
      prisma.learningTrack.findMany({
        where: { published: true },
        include: {
          category: true,
          modules: {
            include: { lessons: { select: { id: true }, orderBy: { sortOrder: 'asc' } } },
          },
        },
        orderBy: { sortOrder: 'asc' },
        take: 4,
      }),
      prisma.lessonProgress.findMany({
        where: { userId, completedAt: { not: null } },
        select: { lessonId: true },
      }),
      prisma.userAchievement.findMany({
        where: { userId },
        include: { achievement: true },
        orderBy: { awardedAt: 'desc' },
        take: 4,
      }),
      prisma.notification.count({ where: { userId, readAt: null } }),
      prisma.notification.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 4 }),
      prisma.learningResource.findMany({
        where: { published: true },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
      prisma.certificate.count({ where: { userId, revokedAt: null } }),
      prisma.userAchievement.count({ where: { userId } }),
      prisma.eventRegistration.count({
        where: { userId, status: { in: ['REGISTERED', 'WAITLISTED'] } },
      }),
      prisma.project.count({
        where: {
          status: { in: ['RECRUITING', 'IN_PROGRESS'] },
          OR: [{ leaderId: userId }, { members: { some: { userId } } }],
        },
      }),
    ]);

    const completedSet = new Set(completedLessons.map((row) => row.lessonId));
    const learning = tracks.map((track) => {
      const lessonIds = track.modules.flatMap((module) =>
        module.lessons.map((lesson) => lesson.id),
      );
      const completed = lessonIds.filter((id) => completedSet.has(id)).length;
      return {
        id: track.id,
        slug: track.slug,
        title: track.title,
        difficulty: track.difficulty,
        category: track.category.name,
        totalLessons: lessonIds.length,
        completedLessons: completed,
        percent: lessonIds.length === 0 ? 0 : Math.round((completed / lessonIds.length) * 100),
      };
    });

    const profile = user.profile;
    const profileComplete = Boolean(
      profile && profile.bio && profile.skills.length > 0 && profile.avatarUrl,
    );

    res.json({
      data: {
        user: {
          id: user.id,
          fullName: user.fullName,
          avatarUrl: profile?.avatarUrl ?? null,
          role: user.role,
          membershipStatus: user.membershipStatus,
          emailVerified: Boolean(user.emailVerifiedAt),
          department: profile?.department?.name ?? null,
          academicYear: profile?.academicYear?.label ?? null,
          profileComplete,
          memberSince: user.createdAt.toISOString(),
        },
        membership: application
          ? {
              status: application.status,
              submittedAt: application.submittedAt.toISOString(),
              reviewedAt: application.reviewedAt?.toISOString() ?? null,
              decisionNote: application.decisionNote,
            }
          : null,
        upcomingEvents: upcomingRegistrations.map((registration) => ({
          registrationStatus: registration.status,
          id: registration.event.id,
          slug: registration.event.slug,
          title: registration.event.title,
          type: registration.event.type,
          startsAt: registration.event.startsAt.toISOString(),
          endsAt: registration.event.endsAt.toISOString(),
          venue: registration.event.venue,
          timezone: registration.event.timezone,
        })),
        announcements: announcements.map((announcement) => ({
          id: announcement.id,
          title: announcement.title,
          body: announcement.body,
          pinned: announcement.pinned,
          publishedAt: announcement.publishedAt?.toISOString() ?? null,
          visibility: announcement.visibility,
        })),
        projects: projects.map((project) => ({
          id: project.id,
          slug: project.slug,
          title: project.title,
          summary: project.summary,
          status: project.status,
          technologies: project.technologies,
          leader: project.leader,
          memberCount: project._count.members,
        })),
        learning,
        resources: resources.map((resource) => ({
          id: resource.id,
          title: resource.title,
          description: resource.description,
          url: resource.url,
          type: resource.type,
        })),
        achievements: achievements.map((row) => ({
          code: row.achievement.code,
          title: row.achievement.title,
          description: row.achievement.description,
          icon: row.achievement.icon,
          awardedAt: row.awardedAt.toISOString(),
        })),
        notifications: {
          unread: unreadNotifications,
          latest: latestNotifications.map((notification) => ({
            id: notification.id,
            type: notification.type,
            title: notification.title,
            body: notification.body,
            link: notification.link,
            read: Boolean(notification.readAt),
            createdAt: notification.createdAt.toISOString(),
          })),
        },
        stats: {
          completedLessons: completedLessons.length,
          registeredEvents: eventRegistrationsCount,
          activeProjects: activeProjectCount,
          achievements: achievementCount,
          certificates: certificatesCount,
        },
      },
    });
  }),
);
