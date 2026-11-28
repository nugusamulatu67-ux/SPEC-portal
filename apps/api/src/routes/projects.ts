import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  addProjectMemberSchema,
  buildPageMeta,
  createProjectSchema,
  milestoneSchema,
  milestoneUpdateSchema,
  projectApplicationDecisionSchema,
  projectApplicationSchema,
  projectDecisionSchema,
  projectMemberRoleSchema,
  projectQuerySchema,
  projectStatusSchema,
  projectUpdatePostSchema,
  taskSchema,
  taskUpdateSchema,
  updateProjectSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { conflict, forbidden, notFound } from '../lib/errors';
import { isStaff, requireMember, requirePermission } from '../middleware/session';
import { uniqueSlug } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';
import { createNotification, notifyMany, notifyStaff } from '../lib/notifications';
import { ACHIEVEMENT_CODES, awardAchievement } from '../lib/achievements';
import { isApprovedMember } from '../lib/auth-context';
import type { AuthContext } from '../lib/auth-context';

export const projectsRouter = Router();
export const adminProjectsRouter = Router();

const userSummary = {
  id: true,
  fullName: true,
  profile: { select: { avatarUrl: true } },
} satisfies Prisma.UserSelect;

const memberUserSummary = {
  id: true,
  fullName: true,
  profile: {
    select: {
      avatarUrl: true,
      skills: true,
      department: { select: { name: true } },
      academicYear: { select: { label: true } },
    },
  },
} satisfies Prisma.UserSelect;

const projectDetailInclude = {
  leader: { select: userSummary },
  members: {
    include: { user: { select: memberUserSummary } },
    orderBy: { joinedAt: 'asc' as const },
  },
  milestones: { orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }] },
  tasks: {
    include: { assignee: { select: { id: true, fullName: true } } },
    orderBy: { createdAt: 'asc' as const },
  },
  updates: {
    include: { author: { select: { id: true, fullName: true } } },
    orderBy: { createdAt: 'desc' as const },
    take: 30,
  },
} satisfies Prisma.ProjectInclude;

type ProjectDetail = Prisma.ProjectGetPayload<{ include: typeof projectDetailInclude }>;

const VISIBLE_PUBLIC_STATUSES: ('RECRUITING' | 'IN_PROGRESS' | 'COMPLETED' | 'ARCHIVED')[] = [
  'RECRUITING',
  'IN_PROGRESS',
  'COMPLETED',
  'ARCHIVED',
];

function isProjectMember(
  auth: AuthContext,
  project: { leaderId: string; members: { userId: string }[] },
): boolean {
  return (
    project.leaderId === auth.userId ||
    project.members.some((member) => member.userId === auth.userId)
  );
}

function canManageProject(
  auth: AuthContext | undefined,
  project: { leaderId: string; members: { userId: string; role: string }[] },
): boolean {
  if (!auth) return false;
  if (isStaff(auth)) return true;
  if (project.leaderId === auth.userId) return true;
  return project.members.some(
    (member) => member.userId === auth.userId && member.role === 'LEADER',
  );
}

function canViewProject(auth: AuthContext | undefined, project: ProjectDetail): boolean {
  if (auth && (isStaff(auth) || isProjectMember(auth, project))) return true;
  if (project.status === 'PROPOSED' || project.status === 'REJECTED') return false;
  if (project.visibility === 'PUBLIC') return true;
  if (project.visibility === 'MEMBERS') return Boolean(auth && isApprovedMember(auth));
  return false;
}

function serializeProjectList(
  project: Prisma.ProjectGetPayload<{
    include: {
      leader: { select: typeof userSummary };
      _count: { select: { members: true; milestones: true; tasks: true } };
    };
  }>,
) {
  return {
    id: project.id,
    slug: project.slug,
    title: project.title,
    summary: project.summary,
    category: project.category,
    coverImageUrl: project.coverImageUrl,
    status: project.status,
    visibility: project.visibility,
    technologies: project.technologies,
    requiredSkills: project.requiredSkills,
    githubUrl: project.visibility === 'PUBLIC' ? project.githubUrl : null,
    demoUrl: project.demoUrl,
    leader: {
      id: project.leader.id,
      fullName: project.leader.fullName,
      avatarUrl: project.leader.profile?.avatarUrl ?? null,
    },
    memberCount: project._count.members,
    milestoneCount: project._count.milestones,
    taskCount: project._count.tasks,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

function serializeProjectDetail(
  project: ProjectDetail,
  auth: AuthContext | undefined,
  manage: boolean,
) {
  const team = project.members.map((member) => ({
    userId: member.userId,
    role: member.role,
    joinedAt: member.joinedAt.toISOString(),
    fullName: member.user.fullName,
    avatarUrl: member.user.profile?.avatarUrl ?? null,
    skills: member.user.profile?.skills ?? [],
    department: member.user.profile?.department.name ?? null,
    academicYear: member.user.profile?.academicYear.label ?? null,
  }));
  const leaderInTeam = team.some((member) => member.userId === project.leaderId);
  if (!leaderInTeam) {
    team.unshift({
      userId: project.leader.id,
      role: 'LEADER',
      joinedAt: project.createdAt.toISOString(),
      fullName: project.leader.fullName,
      avatarUrl: project.leader.profile?.avatarUrl ?? null,
      skills: [],
      department: null,
      academicYear: null,
    });
  }

  const totalMilestones = project.milestones.length;
  const completedMilestones = project.milestones.filter(
    (milestone) => milestone.completedAt !== null,
  ).length;
  const totalTasks = project.tasks.length;
  const doneTasks = project.tasks.filter((task) => task.status === 'DONE').length;
  const progress =
    totalTasks > 0
      ? Math.round((doneTasks / totalTasks) * 100)
      : totalMilestones > 0
        ? Math.round((completedMilestones / totalMilestones) * 100)
        : project.status === 'COMPLETED'
          ? 100
          : 0;

  const inTeam = auth ? isProjectMember(auth, project) : false;
  const memberView = Boolean(auth && isApprovedMember(auth));

  return {
    id: project.id,
    slug: project.slug,
    title: project.title,
    summary: project.summary,
    description: project.description,
    category: project.category,
    coverImageUrl: project.coverImageUrl,
    status: project.status,
    visibility: project.visibility,
    technologies: project.technologies,
    requiredSkills: project.requiredSkills,
    githubUrl: project.githubUrl,
    demoUrl: project.demoUrl,
    reviewNote: manage ? project.reviewNote : null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    approvedAt: project.approvedAt?.toISOString() ?? null,
    completedAt: project.completedAt?.toISOString() ?? null,
    leader: {
      id: project.leader.id,
      fullName: project.leader.fullName,
      avatarUrl: project.leader.profile?.avatarUrl ?? null,
    },
    team,
    milestones: project.milestones.map((milestone) => ({
      id: milestone.id,
      title: milestone.title,
      description: milestone.description,
      dueDate: milestone.dueDate?.toISOString() ?? null,
      completedAt: milestone.completedAt?.toISOString() ?? null,
      sortOrder: milestone.sortOrder,
    })),
    tasks:
      inTeam || manage
        ? project.tasks.map((task) => ({
            id: task.id,
            title: task.title,
            description: task.description,
            status: task.status,
            milestoneId: task.milestoneId,
            assignee: task.assignee
              ? { id: task.assignee.id, fullName: task.assignee.fullName }
              : null,
            dueDate: task.dueDate?.toISOString() ?? null,
            createdAt: task.createdAt.toISOString(),
            updatedAt: task.updatedAt.toISOString(),
          }))
        : [],
    updates: project.updates.map((update) => ({
      id: update.id,
      title: update.title,
      body: update.body,
      createdAt: update.createdAt.toISOString(),
      author: { id: update.author.id, fullName: update.author.fullName },
    })),
    progress,
    counts: {
      members: team.length,
      milestones: totalMilestones,
      completedMilestones,
      tasks: totalTasks,
      doneTasks,
      openTasks: totalTasks - doneTasks,
    },
    permissions: {
      canManage: manage,
      isMember: inTeam,
      canApply:
        Boolean(auth) &&
        memberView &&
        !inTeam &&
        project.status === 'RECRUITING' &&
        project.visibility !== 'PRIVATE',
    },
  };
}

async function findProjectDetail(idOrSlug: string): Promise<ProjectDetail | null> {
  return prisma.project.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: projectDetailInclude,
  });
}

async function loadProjectOr404(idOrSlug: string): Promise<ProjectDetail> {
  const project = await findProjectDetail(idOrSlug);
  if (!project) throw notFound('Project not found.');
  return project;
}

async function assertCanManage(auth: AuthContext, project: ProjectDetail): Promise<void> {
  if (!canManageProject(auth, project)) throw forbidden();
}

function assertApprovedTeamMember(project: ProjectDetail, userId: string | null | undefined): void {
  if (!userId) return;
  const isMember = project.members.some((member) => member.userId === userId);
  if (!isMember && project.leaderId !== userId) {
    throw conflict('The assignee must be part of the project team.', 'ASSIGNEE_NOT_IN_TEAM');
  }
}

/* ------------------------------------------------------------------ */
/* Public + member browsing                                            */
/* ------------------------------------------------------------------ */

projectsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const query = parseInput(projectQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const staff = req.auth ? isStaff(req.auth) : false;
    const memberView = Boolean(req.auth && isApprovedMember(req.auth));

    const and: Prisma.ProjectWhereInput[] = [];

    if (query.mine) {
      if (!req.auth) throw forbidden('Sign in to view your projects.');
      and.push({
        OR: [{ leaderId: req.auth.userId }, { members: { some: { userId: req.auth.userId } } }],
      });
    }

    if (staff) {
      if (query.status) and.push({ status: query.status });
      if (query.visibility) and.push({ visibility: query.visibility });
    } else if (query.mine) {
      // The caller scope above limits results to projects they lead or belong to.
      // Their own proposals and rejected/private projects remain visible in "My projects".
      if (query.status) and.push({ status: query.status });
    } else {
      const permittedStatuses = query.status
        ? VISIBLE_PUBLIC_STATUSES.filter((status) => status === query.status)
        : VISIBLE_PUBLIC_STATUSES;
      and.push({ status: { in: permittedStatuses.length ? permittedStatuses : [] } });
      and.push({ visibility: memberView ? { in: ['PUBLIC', 'MEMBERS'] } : 'PUBLIC' });
    }

    if (query.category) and.push({ category: query.category });
    if (query.technology) and.push({ technologies: { has: query.technology } });
    if (query.q) {
      and.push({
        OR: [
          { title: { contains: query.q, mode: 'insensitive' } },
          { summary: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
          { technologies: { has: query.q } },
        ],
      });
    }

    const where: Prisma.ProjectWhereInput = and.length ? { AND: and } : {};

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        include: {
          leader: { select: userSummary },
          _count: { select: { members: true, milestones: true, tasks: true } },
        },
        orderBy: [{ updatedAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    res.json({
      data: projects.map(serializeProjectList),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

projectsRouter.get(
  '/technology-options',
  asyncHandler(async (_req, res) => {
    const rows = await prisma.project.findMany({
      where: { visibility: 'PUBLIC', status: { in: [...VISIBLE_PUBLIC_STATUSES] } },
      select: { technologies: true },
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const technology of row.technologies) {
        counts.set(technology, (counts.get(technology) ?? 0) + 1);
      }
    }
    const options = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 40)
      .map(([value, count]) => ({ value, count }));
    res.json({ data: options });
  }),
);

projectsRouter.get(
  '/:projectId',
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    if (!canViewProject(req.auth, project)) {
      if (!req.auth) throw notFound('Project not found.');
      throw forbidden('This project is private to its team.');
    }
    const manage = req.auth ? canManageProject(req.auth, project) : false;
    const base = serializeProjectDetail(project, req.auth, manage);

    const applications = manage
      ? await prisma.projectApplication.findMany({
          where: { projectId: project.id },
          include: { user: { select: memberUserSummary } },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    res.json({
      data: {
        ...base,
        applications:
          applications?.map((application) => ({
            id: application.id,
            message: application.message,
            status: application.status,
            decisionNote: application.decisionNote,
            createdAt: application.createdAt.toISOString(),
            user: {
              id: application.user.id,
              fullName: application.user.fullName,
              avatarUrl: application.user.profile?.avatarUrl ?? null,
              skills: application.user.profile?.skills ?? [],
              department: application.user.profile?.department.name ?? null,
              academicYear: application.user.profile?.academicYear.label ?? null,
            },
          })) ?? null,
        myApplication:
          req.auth && !manage
            ? await prisma.projectApplication
                .findFirst({
                  where: { projectId: project.id, userId: req.auth.userId },
                  orderBy: { createdAt: 'desc' },
                })
                .then((application) =>
                  application
                    ? {
                        id: application.id,
                        status: application.status,
                        decisionNote: application.decisionNote,
                        message: application.message,
                        createdAt: application.createdAt.toISOString(),
                      }
                    : null,
                )
            : null,
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Proposals and project management                                    */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(createProjectSchema, req.body);
    const auth = req.auth!;

    if (data.visibility === 'PUBLIC' && !data.description) {
      throw conflict(
        'A detailed description is required for public projects.',
        'DESCRIPTION_REQUIRED',
      );
    }

    const slug = await uniqueSlug(data.title, async (candidate) => {
      const existing = await prisma.project.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      return Boolean(existing);
    });

    const project = await prisma.$transaction(async (tx) => {
      const created = await tx.project.create({
        data: {
          slug,
          title: data.title,
          summary: data.summary,
          description: data.description,
          technologies: data.technologies,
          requiredSkills: data.requiredSkills,
          category: data.category || null,
          coverImageUrl: data.coverImageUrl ?? null,
          visibility: data.visibility,
          githubUrl: data.githubUrl ?? null,
          demoUrl: data.demoUrl ?? null,
          status: 'PROPOSED',
          leaderId: auth.userId,
          members: { create: { userId: auth.userId, role: 'LEADER' } },
        },
      });
      await notifyStaff(tx, {
        type: 'PROJECT',
        title: 'New project proposal',
        body: `${auth.fullName} proposed “${created.title}”. Review it in the admin portal.`,
        link: '/admin/projects',
      });
      await writeAudit(tx, {
        actorId: auth.userId,
        action: 'project.proposed',
        targetType: 'Project',
        targetId: created.id,
        metadata: { title: created.title },
        req,
      });
      return created;
    });

    res.status(201).json({
      data: {
        id: project.id,
        slug: project.slug,
        status: project.status,
        message: 'Your project proposal was submitted for review.',
      },
    });
  }),
);

projectsRouter.patch(
  '/:projectId',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(updateProjectSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    if (project.status === 'ARCHIVED' && !isStaff(req.auth!)) {
      throw conflict('Archived projects can only be edited by administrators.', 'PROJECT_ARCHIVED');
    }

    const updated = await prisma.project.update({
      where: { id: project.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.summary !== undefined ? { summary: data.summary } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.technologies !== undefined ? { technologies: data.technologies } : {}),
        ...(data.requiredSkills !== undefined ? { requiredSkills: data.requiredSkills } : {}),
        ...(data.category !== undefined ? { category: data.category || null } : {}),
        ...(data.coverImageUrl !== undefined ? { coverImageUrl: data.coverImageUrl ?? null } : {}),
        ...(data.visibility !== undefined ? { visibility: data.visibility } : {}),
        ...(data.githubUrl !== undefined ? { githubUrl: data.githubUrl ?? null } : {}),
        ...(data.demoUrl !== undefined ? { demoUrl: data.demoUrl ?? null } : {}),
      },
    });

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'project.updated',
      targetType: 'Project',
      targetId: project.id,
      metadata: { title: updated.title },
      req,
    });

    res.json({ data: { id: updated.id, slug: updated.slug, message: 'Project updated.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Team applications                                                   */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/:projectId/apply',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(projectApplicationSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    const auth = req.auth!;

    if (project.status !== 'RECRUITING') {
      throw conflict('This project is not currently recruiting.', 'NOT_RECRUITING');
    }
    if (project.visibility === 'PRIVATE') {
      throw forbidden('This project is private to its team.');
    }
    if (isProjectMember(auth, project)) {
      throw conflict('You are already part of this project team.', 'ALREADY_TEAM_MEMBER');
    }

    const pending = await prisma.projectApplication.findFirst({
      where: { projectId: project.id, userId: auth.userId, status: 'PENDING' },
    });
    if (pending) {
      throw conflict(
        'You already have a pending application for this project.',
        'APPLICATION_PENDING',
      );
    }
    const approved = await prisma.projectApplication.findFirst({
      where: { projectId: project.id, userId: auth.userId, status: 'APPROVED' },
    });
    if (approved) {
      throw conflict('You were already approved for this project.', 'APPLICATION_APPROVED');
    }

    await prisma.$transaction(async (tx) => {
      await tx.projectApplication.create({
        data: { projectId: project.id, userId: auth.userId, message: data.message },
      });
      await createNotification(tx, {
        userId: project.leaderId,
        type: 'PROJECT',
        title: 'New team application',
        body: `${auth.fullName} applied to join “${project.title}”.`,
        link: `/app/projects/${project.id}`,
      });
      await writeAudit(tx, {
        actorId: auth.userId,
        action: 'project.application.created',
        targetType: 'Project',
        targetId: project.id,
        req,
      });
    });

    res
      .status(201)
      .json({ data: { message: 'Application submitted. The project team will review it.' } });
  }),
);

projectsRouter.get(
  '/:projectId/applications',
  requireMember,
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const applications = await prisma.projectApplication.findMany({
      where: { projectId: project.id },
      include: { user: { select: memberUserSummary } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      data: applications.map((application) => ({
        id: application.id,
        message: application.message,
        status: application.status,
        decisionNote: application.decisionNote,
        createdAt: application.createdAt.toISOString(),
        user: {
          id: application.user.id,
          fullName: application.user.fullName,
          avatarUrl: application.user.profile?.avatarUrl ?? null,
          skills: application.user.profile?.skills ?? [],
          department: application.user.profile?.department.name ?? null,
          academicYear: application.user.profile?.academicYear.label ?? null,
        },
      })),
    });
  }),
);

projectsRouter.post(
  '/:projectId/applications/:applicationId/decision',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(projectApplicationDecisionSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const application = await prisma.projectApplication.findFirst({
      where: { id: req.params.applicationId, projectId: project.id },
      include: { user: { select: { id: true, fullName: true } } },
    });
    if (!application) throw notFound('Application not found.');
    if (application.status !== 'PENDING') {
      throw conflict('This application has already been reviewed.', 'APPLICATION_REVIEWED');
    }

    await prisma.$transaction(async (tx) => {
      await tx.projectApplication.update({
        where: { id: application.id },
        data: {
          status: data.status,
          decisionNote: data.note || null,
          reviewedById: req.auth!.userId,
          reviewedAt: new Date(),
        },
      });
      if (data.status === 'APPROVED') {
        await tx.projectMember.upsert({
          where: { projectId_userId: { projectId: project.id, userId: application.userId } },
          create: { projectId: project.id, userId: application.userId, role: 'MEMBER' },
          update: {},
        });
      }
      await createNotification(tx, {
        userId: application.userId,
        type: 'PROJECT',
        title: data.status === 'APPROVED' ? 'Team application approved' : 'Team application update',
        body:
          data.status === 'APPROVED'
            ? `You joined the team for “${project.title}”.`
            : `Your application to “${project.title}” was not accepted.${data.note ? ` Note: ${data.note}` : ''}`,
        link: `/app/projects/${project.id}`,
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'project.application.decided',
        targetType: 'ProjectApplication',
        targetId: application.id,
        metadata: { status: data.status, projectId: project.id },
        req,
      });
    });

    res.json({ data: { message: `Application ${data.status.toLowerCase()}.` } });
  }),
);

/* ------------------------------------------------------------------ */
/* Team membership                                                     */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/:projectId/members',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(addProjectMemberSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const user = await prisma.user.findUnique({
      where: { id: data.userId },
      select: { id: true, fullName: true, membershipStatus: true, role: true, status: true },
    });
    if (!user) throw notFound('Member not found.');
    if (
      user.status !== 'ACTIVE' ||
      (user.membershipStatus !== 'APPROVED' && user.role === 'MEMBER')
    ) {
      throw conflict(
        'Only approved, active club members can join a project team.',
        'MEMBER_NOT_APPROVED',
      );
    }
    const existing = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId: project.id, userId: user.id } },
    });
    if (existing) throw conflict('This member is already on the team.', 'ALREADY_TEAM_MEMBER');

    await prisma.$transaction(async (tx) => {
      await tx.projectMember.create({
        data: { projectId: project.id, userId: user.id, role: 'MEMBER' },
      });
      await createNotification(tx, {
        userId: user.id,
        type: 'PROJECT',
        title: 'Added to a project team',
        body: `You were added to “${project.title}”.`,
        link: `/app/projects/${project.id}`,
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'project.member.added',
        targetType: 'Project',
        targetId: project.id,
        metadata: { userId: user.id },
        req,
      });
    });

    res.status(201).json({ data: { message: `${user.fullName} was added to the team.` } });
  }),
);

projectsRouter.patch(
  '/:projectId/members/:userId',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(projectMemberRoleSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const membership = project.members.find((member) => member.userId === req.params.userId);
    if (!membership) throw notFound('Team member not found.');
    if (membership.userId === project.leaderId && data.role !== 'LEADER') {
      throw conflict(
        'The project creator must remain a leader. Transfer leadership instead.',
        'CANNOT_DEMOTE_CREATOR',
      );
    }

    await prisma.projectMember.update({
      where: { id: membership.id },
      data: { role: data.role },
    });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'project.member.role_changed',
      targetType: 'Project',
      targetId: project.id,
      metadata: { userId: membership.userId, role: data.role },
      req,
    });

    res.json({ data: { message: 'Team role updated.' } });
  }),
);

projectsRouter.delete(
  '/:projectId/members/:userId',
  requireMember,
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    const auth = req.auth!;
    const removingSelf = req.params.userId === auth.userId;
    if (!removingSelf) await assertCanManage(auth, project);

    if (req.params.userId === project.leaderId) {
      throw conflict(
        'The project leader cannot leave the team. Transfer leadership first.',
        'LEADER_CANNOT_LEAVE',
      );
    }
    const membership = project.members.find((member) => member.userId === req.params.userId);
    if (!membership) throw notFound('Team member not found.');

    await prisma.projectMember.delete({ where: { id: membership.id } });
    await writeAudit(prisma, {
      actorId: auth.userId,
      action: removingSelf ? 'project.member.left' : 'project.member.removed',
      targetType: 'Project',
      targetId: project.id,
      metadata: { userId: membership.userId },
      req,
    });

    res.json({
      data: { message: removingSelf ? 'You left the project team.' : 'Team member removed.' },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Milestones                                                          */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/:projectId/milestones',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(milestoneSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const milestone = await prisma.projectMilestone.create({
      data: {
        projectId: project.id,
        title: data.title,
        description: data.description || null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        sortOrder: data.sortOrder ?? project.milestones.length,
      },
    });

    res.status(201).json({ data: { id: milestone.id, message: 'Milestone created.' } });
  }),
);

projectsRouter.patch(
  '/:projectId/milestones/:milestoneId',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(milestoneUpdateSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const milestone = project.milestones.find((item) => item.id === req.params.milestoneId);
    if (!milestone) throw notFound('Milestone not found.');

    await prisma.projectMilestone.update({
      where: { id: milestone.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.dueDate !== undefined
          ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
          : {}),
        ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        ...(data.completed !== undefined
          ? { completedAt: data.completed ? new Date() : null }
          : {}),
      },
    });

    res.json({ data: { message: 'Milestone updated.' } });
  }),
);

projectsRouter.delete(
  '/:projectId/milestones/:milestoneId',
  requireMember,
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);
    const milestone = project.milestones.find((item) => item.id === req.params.milestoneId);
    if (!milestone) throw notFound('Milestone not found.');
    await prisma.projectMilestone.delete({ where: { id: milestone.id } });
    res.json({ data: { message: 'Milestone deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Tasks                                                               */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/:projectId/tasks',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(taskSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);
    assertApprovedTeamMember(project, data.assigneeId);

    if (
      data.milestoneId &&
      !project.milestones.some((milestone) => milestone.id === data.milestoneId)
    ) {
      throw conflict('Select a milestone that belongs to this project.', 'INVALID_MILESTONE');
    }

    const task = await prisma.projectTask.create({
      data: {
        projectId: project.id,
        title: data.title,
        description: data.description || null,
        status: data.status,
        milestoneId: data.milestoneId ?? null,
        assigneeId: data.assigneeId ?? null,
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
      },
    });

    if (data.assigneeId) {
      await createNotification(prisma, {
        userId: data.assigneeId,
        type: 'PROJECT',
        title: 'New project task assigned',
        body: `“${data.title}” was assigned to you in ${project.title}.`,
        link: `/app/projects/${project.id}`,
      });
    }

    res.status(201).json({ data: { id: task.id, message: 'Task created.' } });
  }),
);

projectsRouter.patch(
  '/:projectId/tasks/:taskId',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(taskUpdateSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    const auth = req.auth!;
    const task = project.tasks.find((item) => item.id === req.params.taskId);
    if (!task) throw notFound('Task not found.');

    const manage = canManageProject(auth, project);
    const isAssignee = task.assigneeId === auth.userId;
    if (!manage && !isAssignee) throw forbidden();

    if (!manage) {
      // Assignees may only change the status of their own task.
      const allowed = Object.keys(data).every((key) => key === 'status');
      if (!allowed) throw forbidden('Only project leaders can edit task details.');
    }

    assertApprovedTeamMember(project, data.assigneeId);
    if (
      data.milestoneId &&
      !project.milestones.some((milestone) => milestone.id === data.milestoneId)
    ) {
      throw conflict('Select a milestone that belongs to this project.', 'INVALID_MILESTONE');
    }

    await prisma.projectTask.update({
      where: { id: task.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description || null } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.milestoneId !== undefined ? { milestoneId: data.milestoneId ?? null } : {}),
        ...(data.assigneeId !== undefined ? { assigneeId: data.assigneeId ?? null } : {}),
        ...(data.dueDate !== undefined
          ? { dueDate: data.dueDate ? new Date(data.dueDate) : null }
          : {}),
      },
    });

    if (data.assigneeId && data.assigneeId !== task.assigneeId) {
      await createNotification(prisma, {
        userId: data.assigneeId,
        type: 'PROJECT',
        title: 'New project task assigned',
        body: `“${task.title}” was assigned to you in ${project.title}.`,
        link: `/app/projects/${project.id}`,
      });
    }

    res.json({ data: { message: 'Task updated.' } });
  }),
);

projectsRouter.delete(
  '/:projectId/tasks/:taskId',
  requireMember,
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);
    const task = project.tasks.find((item) => item.id === req.params.taskId);
    if (!task) throw notFound('Task not found.');
    await prisma.projectTask.delete({ where: { id: task.id } });
    res.json({ data: { message: 'Task deleted.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Project updates                                                     */
/* ------------------------------------------------------------------ */

projectsRouter.post(
  '/:projectId/updates',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(projectUpdatePostSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    await assertCanManage(req.auth!, project);

    const update = await prisma.projectUpdate.create({
      data: {
        projectId: project.id,
        authorId: req.auth!.userId,
        title: data.title,
        body: data.body,
      },
    });

    const teamUserIds = project.members
      .map((member) => member.userId)
      .filter((userId) => userId !== req.auth!.userId);
    await notifyMany(prisma, teamUserIds, {
      type: 'PROJECT',
      title: 'Project update published',
      body: `${project.title}: ${data.title}`,
      link: `/app/projects/${project.id}`,
    });

    res.status(201).json({ data: { id: update.id, message: 'Update published.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin project moderation                                            */
/* ------------------------------------------------------------------ */

adminProjectsRouter.get(
  '/',
  requirePermission('projects:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(projectQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.ProjectWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.visibility ? { visibility: query.visibility } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { summary: { contains: query.q, mode: 'insensitive' } },
              { leader: { fullName: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        include: {
          leader: { select: userSummary },
          _count: { select: { members: true, milestones: true, tasks: true, applications: true } },
        },
        orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    res.json({
      data: projects.map((project) => ({
        ...serializeProjectList(project),
        applicationCount: project._count.applications,
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminProjectsRouter.get(
  '/:projectId',
  requirePermission('projects:manage'),
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    const applications = await prisma.projectApplication.findMany({
      where: { projectId: project.id },
      include: { user: { select: memberUserSummary } },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      data: {
        ...serializeProjectDetail(project, req.auth, true),
        applications: applications.map((application) => ({
          id: application.id,
          message: application.message,
          status: application.status,
          decisionNote: application.decisionNote,
          createdAt: application.createdAt.toISOString(),
          user: {
            id: application.user.id,
            fullName: application.user.fullName,
            avatarUrl: application.user.profile?.avatarUrl ?? null,
            skills: application.user.profile?.skills ?? [],
            department: application.user.profile?.department.name ?? null,
            academicYear: application.user.profile?.academicYear.label ?? null,
          },
        })),
      },
    });
  }),
);

adminProjectsRouter.post(
  '/:projectId/decision',
  requirePermission('projects:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(projectDecisionSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);
    if (project.status !== 'PROPOSED') {
      throw conflict(
        'Only projects awaiting review can be approved or rejected.',
        'PROJECT_ALREADY_REVIEWED',
      );
    }

    const nextStatus = data.status === 'APPROVED' ? 'RECRUITING' : 'REJECTED';

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          status: nextStatus,
          reviewNote: data.note || null,
          approvedAt: data.status === 'APPROVED' ? new Date() : null,
        },
      });
      await createNotification(tx, {
        userId: project.leaderId,
        type: 'PROJECT',
        title:
          data.status === 'APPROVED' ? 'Project proposal approved' : 'Project proposal rejected',
        body:
          data.status === 'APPROVED'
            ? `“${project.title}” is now listed as recruiting.${data.note ? ` Note: ${data.note}` : ''}`
            : `“${project.title}” was not approved.${data.note ? ` Note: ${data.note}` : ''}`,
        link: `/app/projects/${project.id}`,
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'project.reviewed',
        targetType: 'Project',
        targetId: project.id,
        metadata: { status: nextStatus, note: data.note ?? null },
        req,
      });
    });

    res.json({ data: { message: `Project ${data.status.toLowerCase()}.` } });
  }),
);

adminProjectsRouter.patch(
  '/:projectId/status',
  requirePermission('projects:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(projectStatusSchema, req.body);
    const project = await loadProjectOr404(req.params.projectId);

    if (project.status === data.status) {
      return res.json({ data: { message: 'Project status is already up to date.' } });
    }

    await prisma.$transaction(async (tx) => {
      await tx.project.update({
        where: { id: project.id },
        data: {
          status: data.status,
          completedAt: data.status === 'COMPLETED' ? (project.completedAt ?? new Date()) : null,
        },
      });

      if (data.status === 'COMPLETED') {
        const memberIds = project.members.map((member) => member.userId);
        for (const userId of memberIds) {
          await awardAchievement(
            tx,
            userId,
            ACHIEVEMENT_CODES.FIRST_PROJECT,
            `Completed “${project.title}”`,
          );
        }
        await notifyMany(tx, memberIds, {
          type: 'PROJECT',
          title: 'Project completed',
          body: `“${project.title}” has been marked complete. Congratulations!`,
          link: `/app/projects/${project.id}`,
        });
      } else if (data.status === 'ARCHIVED') {
        await notifyMany(
          tx,
          project.members.map((member) => member.userId),
          {
            type: 'PROJECT',
            title: 'Project archived',
            body: `“${project.title}” was archived by the club team.`,
            link: `/app/projects/${project.id}`,
          },
        );
      }

      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'project.status_changed',
        targetType: 'Project',
        targetId: project.id,
        metadata: { from: project.status, to: data.status },
        req,
      });
    });

    res.json({ data: { message: 'Project status updated.' } });
  }),
);

adminProjectsRouter.delete(
  '/:projectId',
  requirePermission('projects:manage'),
  asyncHandler(async (req, res) => {
    const project = await loadProjectOr404(req.params.projectId);
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'project.deleted',
      targetType: 'Project',
      targetId: project.id,
      metadata: { title: project.title },
      req,
    });
    await prisma.project.delete({ where: { id: project.id } });
    res.json({ data: { message: 'Project deleted.' } });
  }),
);
