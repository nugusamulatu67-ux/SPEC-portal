import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  buildPageMeta,
  createReplySchema,
  createThreadSchema,
  discussionQuerySchema,
  markAnswerSchema,
  reportContentSchema,
  reportQuerySchema,
  reportResolveSchema,
  threadModerationSchema,
  updateThreadSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { conflict, forbidden, notFound } from '../lib/errors';
import { isStaff, requireMember, requirePermission } from '../middleware/session';
import { writeAudit } from '../lib/audit';
import { createNotification, notifyStaff } from '../lib/notifications';

export const discussionsRouter = Router();
export const adminDiscussionsRouter = Router();

const authorSummary = {
  id: true,
  fullName: true,
  role: true,
  profile: { select: { avatarUrl: true, department: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

function canModerate(auth: { role: string }): boolean {
  return auth.role === 'ADMIN' || auth.role === 'SUPER_ADMIN';
}

function serializeAuthor(user: {
  id: string;
  fullName: string;
  role: string;
  profile: { avatarUrl: string | null; department: { name: string } | null } | null;
}) {
  return {
    id: user.id,
    fullName: user.fullName,
    role: user.role,
    avatarUrl: user.profile?.avatarUrl ?? null,
    department: user.profile?.department?.name ?? null,
  };
}

discussionsRouter.get(
  '/threads',
  requireMember,
  asyncHandler(async (req, res) => {
    const query = parseInput(discussionQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.DiscussionThreadWhereInput = {
      ...(query.category ? { category: query.category } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { body: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, threads] = await Promise.all([
      prisma.discussionThread.count({ where }),
      prisma.discussionThread.findMany({
        where,
        include: {
          author: { select: authorSummary },
          _count: { select: { replies: true } },
          replies: { select: { createdAt: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: [{ pinned: 'desc' }, { updatedAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    res.json({
      data: threads.map((thread) => ({
        id: thread.id,
        title: thread.title,
        excerpt: thread.body.slice(0, 240),
        category: thread.category,
        pinned: thread.pinned,
        locked: thread.locked,
        author: serializeAuthor(thread.author),
        replyCount: thread._count.replies,
        lastActivityAt: (thread.replies[0]?.createdAt ?? thread.updatedAt).toISOString(),
        createdAt: thread.createdAt.toISOString(),
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

discussionsRouter.get(
  '/threads/:threadId',
  requireMember,
  asyncHandler(async (req, res) => {
    const thread = await prisma.discussionThread.findUnique({
      where: { id: req.params.threadId },
      include: {
        author: { select: authorSummary },
        replies: {
          include: { author: { select: authorSummary } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
    if (!thread) throw notFound('Discussion not found.');

    const moderator = canModerate(req.auth!) || isStaff(req.auth!);

    res.json({
      data: {
        id: thread.id,
        title: thread.title,
        body: thread.body,
        category: thread.category,
        pinned: thread.pinned,
        locked: thread.locked,
        createdAt: thread.createdAt.toISOString(),
        updatedAt: thread.updatedAt.toISOString(),
        author: serializeAuthor(thread.author),
        replies: thread.replies.map((reply) => ({
          id: reply.id,
          body: reply.body,
          isAnswer: reply.isAnswer,
          createdAt: reply.createdAt.toISOString(),
          author: serializeAuthor(reply.author),
        })),
        permissions: {
          canModerate: moderator,
          canEdit: thread.authorId === req.auth!.userId || moderator,
          canReply: !thread.locked || moderator,
          canMarkAnswer: thread.authorId === req.auth!.userId || moderator,
        },
      },
    });
  }),
);

discussionsRouter.post(
  '/threads',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(createThreadSchema, req.body);

    const duplicate = await prisma.discussionThread.findFirst({
      where: {
        authorId: req.auth!.userId,
        title: data.title,
        createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw conflict(
        'You just posted a thread with this title. Please edit that thread instead.',
        'DUPLICATE_THREAD',
      );
    }

    const thread = await prisma.discussionThread.create({
      data: {
        title: data.title,
        body: data.body,
        category: data.category,
        authorId: req.auth!.userId,
      },
    });

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'discussion.thread.created',
      targetType: 'DiscussionThread',
      targetId: thread.id,
      metadata: { title: thread.title, category: thread.category },
      req,
    });

    res.status(201).json({ data: { id: thread.id, message: 'Discussion posted.' } });
  }),
);

discussionsRouter.patch(
  '/threads/:threadId',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(updateThreadSchema, req.body);
    const thread = await prisma.discussionThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) throw notFound('Discussion not found.');
    if (thread.authorId !== req.auth!.userId && !canModerate(req.auth!)) {
      throw forbidden('You can only edit your own discussions.');
    }

    await prisma.discussionThread.update({
      where: { id: thread.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.body !== undefined ? { body: data.body } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
      },
    });

    res.json({ data: { message: 'Discussion updated.' } });
  }),
);

discussionsRouter.delete(
  '/threads/:threadId',
  requireMember,
  asyncHandler(async (req, res) => {
    const thread = await prisma.discussionThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) throw notFound('Discussion not found.');
    if (thread.authorId !== req.auth!.userId && !canModerate(req.auth!)) {
      throw forbidden('You can only delete your own discussions.');
    }
    await prisma.discussionThread.delete({ where: { id: thread.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'discussion.thread.deleted',
      targetType: 'DiscussionThread',
      targetId: thread.id,
      metadata: { title: thread.title },
      req,
    });
    res.json({ data: { message: 'Discussion deleted.' } });
  }),
);

discussionsRouter.post(
  '/threads/:threadId/replies',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(createReplySchema, req.body);
    const thread = await prisma.discussionThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) throw notFound('Discussion not found.');
    if (thread.locked && !canModerate(req.auth!)) {
      throw conflict('This discussion is locked.', 'THREAD_LOCKED');
    }

    const reply = await prisma.$transaction(async (tx) => {
      const created = await tx.discussionReply.create({
        data: { threadId: thread.id, authorId: req.auth!.userId, body: data.body },
      });
      await tx.discussionThread.update({
        where: { id: thread.id },
        data: { updatedAt: new Date() },
      });
      if (thread.authorId !== req.auth!.userId) {
        await createNotification(tx, {
          userId: thread.authorId,
          type: 'SYSTEM',
          title: 'New reply to your discussion',
          body: `${req.auth!.fullName} replied to “${thread.title}”.`,
          link: `/app/community/${thread.id}`,
        });
      }
      return created;
    });

    res.status(201).json({ data: { id: reply.id, message: 'Reply posted.' } });
  }),
);

discussionsRouter.delete(
  '/replies/:replyId',
  requireMember,
  asyncHandler(async (req, res) => {
    const reply = await prisma.discussionReply.findUnique({
      where: { id: req.params.replyId },
      include: { thread: { select: { id: true, title: true } } },
    });
    if (!reply) throw notFound('Reply not found.');
    if (reply.authorId !== req.auth!.userId && !canModerate(req.auth!)) {
      throw forbidden('You can only delete your own replies.');
    }
    await prisma.discussionReply.delete({ where: { id: reply.id } });
    if (reply.isAnswer) {
      await prisma.discussionReply.updateMany({
        where: { threadId: reply.threadId },
        data: { isAnswer: false },
      });
    }
    res.json({ data: { message: 'Reply deleted.' } });
  }),
);

discussionsRouter.post(
  '/threads/:threadId/answers',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(markAnswerSchema, req.body);
    const thread = await prisma.discussionThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) throw notFound('Discussion not found.');
    if (thread.authorId !== req.auth!.userId && !canModerate(req.auth!)) {
      throw forbidden('Only the thread author or moderators can mark an answer.');
    }
    const reply = await prisma.discussionReply.findFirst({
      where: { id: data.replyId, threadId: thread.id },
    });
    if (!reply) throw notFound('Reply not found.');

    if (reply.isAnswer) {
      await prisma.discussionReply.update({ where: { id: reply.id }, data: { isAnswer: false } });
      return res.json({ data: { message: 'Answer unmarked.' } });
    }

    await prisma.$transaction(async (tx) => {
      await tx.discussionReply.updateMany({
        where: { threadId: thread.id },
        data: { isAnswer: false },
      });
      await tx.discussionReply.update({ where: { id: reply.id }, data: { isAnswer: true } });
      if (reply.authorId !== req.auth!.userId) {
        await createNotification(tx, {
          userId: reply.authorId,
          type: 'SYSTEM',
          title: 'Your reply was marked as the answer',
          body: `In “${thread.title}”.`,
          link: `/app/community/${thread.id}`,
        });
      }
    });

    res.json({ data: { message: 'Answer marked.' } });
  }),
);

discussionsRouter.post(
  '/threads/:threadId/moderation',
  requirePermission('discussions:moderate'),
  asyncHandler(async (req, res) => {
    const data = parseInput(threadModerationSchema, req.body);
    const thread = await prisma.discussionThread.findUnique({ where: { id: req.params.threadId } });
    if (!thread) throw notFound('Discussion not found.');

    await prisma.discussionThread.update({
      where: { id: thread.id },
      data: {
        ...(data.pinned !== undefined ? { pinned: data.pinned } : {}),
        ...(data.locked !== undefined ? { locked: data.locked } : {}),
      },
    });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'discussion.thread.moderated',
      targetType: 'DiscussionThread',
      targetId: thread.id,
      metadata: { ...data },
      req,
    });

    res.json({
      data: {
        message:
          data.locked === true
            ? 'Discussion locked.'
            : data.locked === false
              ? 'Discussion unlocked.'
              : data.pinned
                ? 'Discussion pinned.'
                : 'Discussion updated.',
      },
    });
  }),
);

discussionsRouter.post(
  '/reports',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(reportContentSchema, req.body);

    if (data.targetType === 'THREAD') {
      const thread = await prisma.discussionThread.findUnique({
        where: { id: data.targetId },
        select: { id: true },
      });
      if (!thread) throw notFound('Discussion not found.');
    } else {
      const reply = await prisma.discussionReply.findUnique({
        where: { id: data.targetId },
        select: { id: true },
      });
      if (!reply) throw notFound('Reply not found.');
    }

    const existing = await prisma.contentReport.findFirst({
      where: {
        reporterId: req.auth!.userId,
        status: 'OPEN',
        ...(data.targetType === 'THREAD'
          ? { threadId: data.targetId }
          : { replyId: data.targetId }),
      },
      select: { id: true },
    });
    if (existing) {
      throw conflict(
        'You already reported this content. Moderators will review it.',
        'REPORT_EXISTS',
      );
    }

    const report = await prisma.$transaction(async (tx) => {
      const created = await tx.contentReport.create({
        data: {
          reporterId: req.auth!.userId,
          targetType: data.targetType,
          threadId: data.targetType === 'THREAD' ? data.targetId : null,
          replyId: data.targetType === 'REPLY' ? data.targetId : null,
          reason: data.reason,
        },
      });
      await notifyStaff(tx, {
        type: 'SYSTEM',
        title: 'Content report submitted',
        body: 'A member reported content that needs moderator review.',
        link: '/admin/moderation',
      });
      return created;
    });

    res.status(201).json({ data: { id: report.id, message: 'Report submitted to moderators.' } });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin moderation                                                    */
/* ------------------------------------------------------------------ */

adminDiscussionsRouter.get(
  '/reports',
  requirePermission('discussions:moderate'),
  asyncHandler(async (req, res) => {
    const query = parseInput(reportQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const [total, reports] = await Promise.all([
      prisma.contentReport.count({ where: { status: query.status } }),
      prisma.contentReport.findMany({
        where: { status: query.status },
        include: {
          reporter: { select: { id: true, fullName: true } },
          resolvedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
    ]);

    const threadIds = reports.filter((report) => report.threadId).map((report) => report.threadId!);
    const replyIds = reports.filter((report) => report.replyId).map((report) => report.replyId!);
    const [threads, replies] = await Promise.all([
      threadIds.length
        ? prisma.discussionThread.findMany({
            where: { id: { in: threadIds } },
            select: {
              id: true,
              title: true,
              body: true,
              author: { select: { id: true, fullName: true } },
            },
          })
        : Promise.resolve([]),
      replyIds.length
        ? prisma.discussionReply.findMany({
            where: { id: { in: replyIds } },
            select: {
              id: true,
              body: true,
              threadId: true,
              author: { select: { id: true, fullName: true } },
              thread: { select: { id: true, title: true } },
            },
          })
        : Promise.resolve([]),
    ]);
    const threadMap = new Map(threads.map((thread) => [thread.id, thread]));
    const replyMap = new Map(replies.map((reply) => [reply.id, reply]));

    res.json({
      data: reports.map((report) => ({
        id: report.id,
        targetType: report.targetType,
        reason: report.reason,
        status: report.status,
        createdAt: report.createdAt.toISOString(),
        resolvedAt: report.resolvedAt?.toISOString() ?? null,
        resolutionNote: report.resolutionNote,
        reporter: report.reporter,
        resolvedBy: report.resolvedBy,
        content:
          report.targetType === 'THREAD'
            ? (threadMap.get(report.threadId ?? '') ?? null)
            : (replyMap.get(report.replyId ?? '') ?? null),
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminDiscussionsRouter.patch(
  '/reports/:reportId',
  requirePermission('discussions:moderate'),
  asyncHandler(async (req, res) => {
    const data = parseInput(reportResolveSchema, req.body);
    const report = await prisma.contentReport.findUnique({ where: { id: req.params.reportId } });
    if (!report) throw notFound('Report not found.');
    if (report.status !== 'OPEN') throw conflict('This report has already been handled.');

    await prisma.contentReport.update({
      where: { id: report.id },
      data: {
        status: data.status,
        resolutionNote: data.note || null,
        resolvedById: req.auth!.userId,
        resolvedAt: new Date(),
      },
    });
    await createNotification(prisma, {
      userId: report.reporterId,
      type: 'SYSTEM',
      title: 'Report reviewed',
      body: 'Thank you — a moderator reviewed your content report.',
      link: '/app/community',
    });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'discussion.report.resolved',
      targetType: 'ContentReport',
      targetId: report.id,
      metadata: { status: data.status },
      req,
    });

    res.json({ data: { message: 'Report updated.' } });
  }),
);
