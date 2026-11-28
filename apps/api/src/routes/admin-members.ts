import { Router } from 'express';
import {
  adminApplicationQuerySchema,
  adminMemberQuerySchema,
  adminUpdateMemberSchema,
  assignRoleSchema,
  buildPageMeta,
  canAssignRole,
  membershipDecisionSchema,
  suspendMemberSchema,
  type Role,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { requirePermission } from '../middleware/session';
import { createNotification } from '../lib/notifications';
import { writeAudit } from '../lib/audit';

export const adminMembersRouter = Router();

function memberDto(user: {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  membershipStatus: string;
  status: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
  profile: {
    studentId: string;
    avatarUrl: string | null;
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
    department: user.profile?.department?.name ?? null,
    academicYear: user.profile?.academicYear?.label ?? null,
  };
}

function canManageTarget(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === 'SUPER_ADMIN') return true;
  if (actorRole === 'ADMIN') return targetRole === 'MEMBER' || targetRole === 'EVENT_ORGANIZER';
  return false;
}

adminMembersRouter.get(
  '/applications',
  requirePermission('membership:review'),
  asyncHandler(async (req, res) => {
    const query = parseInput(adminApplicationQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where = {
      status: query.status,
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

    const [total, applications] = await Promise.all([
      prisma.membershipApplication.count({ where }),
      prisma.membershipApplication.findMany({
        where,
        orderBy: { submittedAt: 'asc' },
        skip,
        take,
        include: {
          user: {
            include: {
              profile: { include: { department: true, academicYear: true } },
            },
          },
          reviewedBy: { select: { id: true, fullName: true } },
        },
      }),
    ]);

    res.json({
      data: applications.map((application) => ({
        id: application.id,
        status: application.status,
        note: application.note,
        decisionNote: application.decisionNote,
        submittedAt: application.submittedAt.toISOString(),
        reviewedAt: application.reviewedAt?.toISOString() ?? null,
        reviewedBy: application.reviewedBy,
        applicant: {
          ...memberDto(application.user),
          bio: application.user.profile?.bio ?? null,
          skills: application.user.profile?.skills ?? [],
          languages: application.user.profile?.languages ?? [],
          interests: application.user.profile?.programmingInterests ?? [],
          experienceLevel: application.user.profile?.experienceLevel ?? null,
        },
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminMembersRouter.patch(
  '/applications/:id',
  requirePermission('membership:review'),
  asyncHandler(async (req, res) => {
    const data = parseInput(membershipDecisionSchema, req.body);
    const application = await prisma.membershipApplication.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!application) throw notFound('Application not found.');
    if (application.status !== 'PENDING') {
      throw conflict('This application has already been reviewed.', 'ALREADY_REVIEWED');
    }
    if (data.status === 'APPROVED' && application.user.status === 'SUSPENDED') {
      throw conflict('Reactivate the account before approving membership.', 'ACCOUNT_SUSPENDED');
    }

    await prisma.$transaction(async (tx) => {
      await tx.membershipApplication.update({
        where: { id: application.id },
        data: {
          status: data.status,
          decisionNote: data.note || null,
          reviewedAt: new Date(),
          reviewedById: req.auth!.userId,
        },
      });
      await tx.user.update({
        where: { id: application.userId },
        data: { membershipStatus: data.status },
      });
      await createNotification(tx, {
        userId: application.userId,
        type: 'MEMBERSHIP',
        title: data.status === 'APPROVED' ? 'Membership approved' : 'Membership application update',
        body:
          data.status === 'APPROVED'
            ? 'Welcome to SPEC. Your membership has been approved — the member dashboard is now fully unlocked.'
            : `Your membership application was not approved.${data.note ? ` Note: ${data.note}` : ''}`,
        link: data.status === 'APPROVED' ? '/app' : '/membership-status',
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: data.status === 'APPROVED' ? 'membership.approved' : 'membership.rejected',
        targetType: 'MembershipApplication',
        targetId: application.id,
        metadata: { applicantId: application.userId, note: data.note || null },
        req,
      });
    });

    res.json({
      data: {
        message: data.status === 'APPROVED' ? 'Application approved.' : 'Application rejected.',
      },
    });
  }),
);

adminMembersRouter.get(
  '/members',
  requirePermission('members:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(adminMemberQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.membership ? { membershipStatus: query.membership } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { fullName: { contains: query.q, mode: 'insensitive' as const } },
              { email: { contains: query.q, mode: 'insensitive' as const } },
              {
                profile: { is: { studentId: { contains: query.q, mode: 'insensitive' as const } } },
              },
            ],
          }
        : {}),
    };

    const [total, members] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: { profile: { include: { department: true, academicYear: true } } },
      }),
    ]);

    res.json({
      data: members.map(memberDto),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminMembersRouter.get(
  '/members/:id',
  requirePermission('members:manage'),
  asyncHandler(async (req, res) => {
    const member = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: {
        profile: { include: { department: true, academicYear: true } },
        applicationsSubmitted: { orderBy: { submittedAt: 'desc' } },
        eventRegistrations: {
          include: { event: { select: { id: true, slug: true, title: true, startsAt: true } } },
          orderBy: { registeredAt: 'desc' },
          take: 20,
        },
        projectMemberships: {
          include: { project: { select: { id: true, slug: true, title: true, status: true } } },
        },
        userAchievements: { include: { achievement: true }, orderBy: { awardedAt: 'desc' } },
        certificatesReceived: { orderBy: { issuedAt: 'desc' } },
      },
    });
    if (!member) throw notFound('Member not found.');

    res.json({
      data: {
        ...memberDto(member),
        bio: member.profile?.bio ?? null,
        skills: member.profile?.skills ?? [],
        languages: member.profile?.languages ?? [],
        interests: member.profile?.programmingInterests ?? [],
        experienceLevel: member.profile?.experienceLevel ?? null,
        githubUrl: member.profile?.githubUrl ?? null,
        linkedinUrl: member.profile?.linkedinUrl ?? null,
        applications: member.applicationsSubmitted.map((application) => ({
          id: application.id,
          status: application.status,
          submittedAt: application.submittedAt.toISOString(),
          reviewedAt: application.reviewedAt?.toISOString() ?? null,
          decisionNote: application.decisionNote,
        })),
        events: member.eventRegistrations.map((registration) => ({
          id: registration.event.id,
          slug: registration.event.slug,
          title: registration.event.title,
          startsAt: registration.event.startsAt.toISOString(),
          status: registration.status,
        })),
        projects: member.projectMemberships.map((membership) => ({
          id: membership.project.id,
          slug: membership.project.slug,
          title: membership.project.title,
          status: membership.project.status,
          role: membership.role,
        })),
        achievements: member.userAchievements.map((row) => ({
          title: row.achievement.title,
          awardedAt: row.awardedAt.toISOString(),
        })),
        certificates: member.certificatesReceived.map((certificate) => ({
          code: certificate.code,
          activity: certificate.activity,
          issuedAt: certificate.issuedAt.toISOString(),
          revokedAt: certificate.revokedAt?.toISOString() ?? null,
        })),
      },
    });
  }),
);

adminMembersRouter.patch(
  '/members/:id',
  requirePermission('members:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(adminUpdateMemberSchema, req.body);
    const member = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { profile: true },
    });
    if (!member) throw notFound('Member not found.');
    if (!canManageTarget(req.auth!.role, member.role)) {
      throw forbidden('Administrators cannot modify other administrators.');
    }
    if (data.status && data.status !== member.status) {
      throw badRequest(
        'Use the suspension endpoint to change account status.',
        'USE_SUSPENSION_ENDPOINT',
      );
    }

    if (data.departmentId) {
      const department = await prisma.department.findFirst({
        where: { id: data.departmentId, active: true },
      });
      if (!department) throw badRequest('Select a valid department.', 'INVALID_DEPARTMENT');
    }
    if (data.academicYearId) {
      const year = await prisma.academicYear.findFirst({
        where: { id: data.academicYearId, active: true },
      });
      if (!year) throw badRequest('Select a valid academic year.', 'INVALID_ACADEMIC_YEAR');
    }
    if (!member.profile) {
      throw conflict('This account does not have a member profile.', 'NO_PROFILE');
    }

    await prisma.$transaction(async (tx) => {
      const userData: { fullName?: string } = {};
      if (data.fullName) userData.fullName = data.fullName;
      if (Object.keys(userData).length > 0) {
        await tx.user.update({ where: { id: member.id }, data: userData });
      }
      await tx.userProfile.update({
        where: { userId: member.id },
        data: {
          ...(data.studentId ? { studentId: data.studentId } : {}),
          ...(data.departmentId ? { departmentId: data.departmentId } : {}),
          ...(data.academicYearId ? { academicYearId: data.academicYearId } : {}),
        },
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'member.updated',
        targetType: 'User',
        targetId: member.id,
        metadata: { fields: Object.keys(data) },
        req,
      });
    });

    const updated = await prisma.user.findUniqueOrThrow({
      where: { id: member.id },
      include: { profile: { include: { department: true, academicYear: true } } },
    });
    res.json({ data: memberDto(updated) });
  }),
);

adminMembersRouter.patch(
  '/members/:id/role',
  requirePermission('roles:assign'),
  asyncHandler(async (req, res) => {
    const data = parseInput(assignRoleSchema, req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw notFound('Member not found.');
    if (target.id === req.auth!.userId) {
      throw forbidden('You cannot change your own role.', 'CANNOT_CHANGE_OWN_ROLE');
    }
    if (!canManageTarget(req.auth!.role, target.role)) {
      throw forbidden('Administrators cannot change the role of another administrator.');
    }
    if (!canAssignRole(req.auth!.role, data.role)) {
      throw forbidden('You cannot assign that role.', 'ROLE_NOT_ASSIGNABLE');
    }
    if (target.role === data.role) {
      throw conflict('That user already has this role.', 'ROLE_UNCHANGED');
    }
    if (target.role === 'SUPER_ADMIN' && target.status === 'ACTIVE') {
      const superAdmins = await prisma.user.count({
        where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      if (superAdmins <= 1)
        throw conflict('The last super administrator cannot be demoted.', 'LAST_SUPER_ADMIN');
    }

    const staffRole = data.role === 'ADMIN' || data.role === 'SUPER_ADMIN';
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: {
          role: data.role,
          ...(staffRole ? { membershipStatus: 'APPROVED' } : {}),
        },
      });
      await createNotification(tx, {
        userId: target.id,
        type: 'SYSTEM',
        title: 'Your club role changed',
        body: `Your SPEC role is now ${data.role.replace('_', ' ').toLowerCase()}.`,
        link: '/app',
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'member.role_changed',
        targetType: 'User',
        targetId: target.id,
        metadata: { from: target.role, to: data.role, note: data.note || null },
        req,
      });
    });

    res.json({ data: { message: 'Role updated.' } });
  }),
);

adminMembersRouter.patch(
  '/members/:id/suspension',
  requirePermission('members:suspend'),
  asyncHandler(async (req, res) => {
    const data = parseInput(suspendMemberSchema, req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw notFound('Member not found.');
    if (target.id === req.auth!.userId) throw forbidden('You cannot suspend your own account.');
    if (!canManageTarget(req.auth!.role, target.role)) {
      throw forbidden('Administrators cannot suspend other administrators.');
    }
    if (data.suspended && target.role === 'SUPER_ADMIN' && target.status === 'ACTIVE') {
      const superAdmins = await prisma.user.count({
        where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
      });
      if (superAdmins <= 1)
        throw conflict('The last super administrator cannot be suspended.', 'LAST_SUPER_ADMIN');
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { status: data.suspended ? 'SUSPENDED' : 'ACTIVE' },
      });
      if (data.suspended) {
        await tx.session.deleteMany({ where: { userId: target.id } });
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: data.suspended ? 'member.suspended' : 'member.reactivated',
        targetType: 'User',
        targetId: target.id,
        metadata: { reason: data.reason || null },
        req,
      });
    });

    res.json({ data: { message: data.suspended ? 'Account suspended.' : 'Account reactivated.' } });
  }),
);
