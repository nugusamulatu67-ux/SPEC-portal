import { Router } from 'express';
import { deleteAccountSchema, updateProfileSchema } from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, parseInput } from '../lib/http';
import { badRequest, conflict, forbidden, notFound, unauthorized } from '../lib/errors';
import { requireAuth } from '../middleware/session';
import { verifyPassword } from '../lib/auth';
import { toAuthUser } from '../lib/auth-context';
import { writeAudit } from '../lib/audit';
import { clearSessionCookie } from '../lib/auth';

export const usersRouter = Router();

function fullProfileDto(user: {
  id: string;
  email: string;
  fullName: string;
  role: string;
  membershipStatus: string;
  status: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  profile: {
    studentId: string;
    bio: string | null;
    avatarUrl: string | null;
    skills: string[];
    languages: string[];
    programmingInterests: string[];
    experienceLevel: string;
    githubUrl: string | null;
    linkedinUrl: string | null;
    portfolioUrl: string | null;
    visibility: string;
    department: { id: string; name: string };
    academicYear: { id: string; label: string };
  } | null;
}) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    membershipStatus: user.membershipStatus,
    status: user.status,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: user.createdAt.toISOString(),
    studentId: user.profile?.studentId ?? null,
    avatarUrl: user.profile?.avatarUrl ?? null,
    bio: user.profile?.bio ?? null,
    skills: user.profile?.skills ?? [],
    languages: user.profile?.languages ?? [],
    programmingInterests: user.profile?.programmingInterests ?? [],
    experienceLevel: user.profile?.experienceLevel ?? null,
    githubUrl: user.profile?.githubUrl ?? null,
    linkedinUrl: user.profile?.linkedinUrl ?? null,
    portfolioUrl: user.profile?.portfolioUrl ?? null,
    visibility: user.profile?.visibility ?? 'MEMBERS',
    department: user.profile?.department ?? null,
    academicYear: user.profile?.academicYear ?? null,
  };
}

usersRouter.get(
  '/me/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: {
        profile: { include: { department: true, academicYear: true } },
      },
    });
    if (!user) throw unauthorized();
    res.json({ data: { profile: fullProfileDto(user) } });
  }),
);

usersRouter.patch(
  '/me/profile',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseInput(updateProfileSchema, req.body);
    const userId = req.auth!.userId;
    const existing = await prisma.userProfile.findUnique({ where: { userId } });
    if (!existing) throw notFound('Profile not found.');

    if (data.academicYearId && data.academicYearId !== existing.academicYearId) {
      const year = await prisma.academicYear.findFirst({
        where: { id: data.academicYearId, active: true },
      });
      if (!year) throw badRequest('Select a valid academic year.', 'INVALID_ACADEMIC_YEAR');
    }

    await prisma.$transaction(async (tx) => {
      if (data.fullName) {
        await tx.user.update({ where: { id: userId }, data: { fullName: data.fullName } });
      }
      await tx.userProfile.update({
        where: { userId },
        data: {
          ...(data.bio !== undefined ? { bio: data.bio || null } : {}),
          ...(data.skills !== undefined ? { skills: data.skills } : {}),
          ...(data.languages !== undefined ? { languages: data.languages } : {}),
          ...(data.githubUrl !== undefined ? { githubUrl: data.githubUrl || null } : {}),
          ...(data.linkedinUrl !== undefined ? { linkedinUrl: data.linkedinUrl || null } : {}),
          ...(data.portfolioUrl !== undefined ? { portfolioUrl: data.portfolioUrl || null } : {}),
          ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl || null } : {}),
          ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
          ...(data.academicYearId !== undefined ? { academicYearId: data.academicYearId } : {}),
        },
      });
    });

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { profile: { include: { department: true, academicYear: true } } },
    });
    res.json({ data: { profile: fullProfileDto(updated), user: toAuthUser(updated) } });
  }),
);

usersRouter.delete(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseInput(deleteAccountSchema, req.body);
    const userId = req.auth!.userId;
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { _count: { select: { projectsLed: true, eventsCreated: true } } },
    });

    const passwordOk = await verifyPassword(data.password, user.passwordHash);
    if (!passwordOk) throw badRequest('Your password is incorrect.', 'INVALID_PASSWORD');

    if (user._count.projectsLed > 0) {
      throw conflict(
        'You lead one or more projects. Transfer leadership or archive those projects before deleting your account.',
        'ACCOUNT_HAS_PROJECTS',
      );
    }
    if (user._count.eventsCreated > 0) {
      throw conflict(
        'You created one or more events. Ask a club administrator to reassign them before deleting your account.',
        'ACCOUNT_HAS_EVENTS',
      );
    }
    if (user.role === 'SUPER_ADMIN') {
      const superAdmins = await prisma.user.count({
        where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      if (superAdmins <= 1) {
        throw conflict(
          'The last super administrator cannot delete their account.',
          'LAST_SUPER_ADMIN',
        );
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    });
    clearSessionCookie(res);
    await writeAudit(prisma, {
      actorId: null,
      action: 'account.deleted_self',
      targetType: 'User',
      targetId: userId,
      req,
    });
    res.json({ data: { message: 'Your account has been deleted.' } });
  }),
);

usersRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        profile: { include: { department: true, academicYear: true } },
        userAchievements: { include: { achievement: true }, orderBy: { awardedAt: 'desc' } },
        projectMemberships: {
          where: {
            project: {
              visibility: 'PUBLIC',
              status: { in: ['RECRUITING', 'IN_PROGRESS', 'COMPLETED'] },
            },
          },
          include: {
            project: {
              select: {
                id: true,
                slug: true,
                title: true,
                summary: true,
                status: true,
                technologies: true,
              },
            },
          },
        },
      },
    });

    if (
      !target ||
      target.status !== 'ACTIVE' ||
      (target.membershipStatus !== 'APPROVED' && target.role === 'MEMBER') ||
      (!target.profile && target.role === 'MEMBER')
    ) {
      throw notFound('Profile not found.');
    }

    const isSelf = req.auth?.userId === target.id;
    const isStaff = req.auth?.role === 'ADMIN' || req.auth?.role === 'SUPER_ADMIN';
    const visibility = target.profile?.visibility ?? 'MEMBERS';

    if (!isSelf && !isStaff) {
      if (visibility === 'PRIVATE') throw notFound('Profile not found.');
      if (visibility === 'MEMBERS') {
        if (!req.auth) throw unauthorized('Sign in to view this member profile.');
        if (req.auth.membershipStatus !== 'APPROVED') {
          throw forbidden('Only approved members can view this profile.', 'MEMBERSHIP_PENDING');
        }
      }
    }

    res.json({
      data: {
        id: target.id,
        fullName: target.fullName,
        avatarUrl: target.profile?.avatarUrl ?? null,
        bio: target.profile?.bio ?? null,
        skills: target.profile?.skills ?? [],
        languages: target.profile?.languages ?? [],
        experienceLevel: target.profile?.experienceLevel ?? null,
        githubUrl: target.profile?.githubUrl ?? null,
        linkedinUrl: target.profile?.linkedinUrl ?? null,
        portfolioUrl: target.profile?.portfolioUrl ?? null,
        department: target.profile?.department?.name ?? null,
        academicYear: target.profile?.academicYear?.label ?? null,
        memberSince: target.createdAt.toISOString(),
        achievements: target.userAchievements.map((row) => ({
          code: row.achievement.code,
          title: row.achievement.title,
          description: row.achievement.description,
          icon: row.achievement.icon,
          awardedAt: row.awardedAt.toISOString(),
        })),
        projects: target.projectMemberships.map((row) => ({
          id: row.project.id,
          slug: row.project.slug,
          title: row.project.title,
          summary: row.project.summary,
          status: row.project.status,
          technologies: row.project.technologies,
          role: row.role,
        })),
      },
    });
  }),
);
