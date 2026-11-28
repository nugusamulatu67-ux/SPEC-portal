import { Router } from 'express';
import { Prisma } from '@prisma/client';
import {
  buildPageMeta,
  challengeQuerySchema,
  createChallengeSchema,
  reviewSubmissionSchema,
  submissionQuerySchema,
  submissionSchema,
  updateChallengeSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, getPageParams, parseInput } from '../lib/http';
import { conflict, notFound } from '../lib/errors';
import { isStaff, requireMember, requirePermission } from '../middleware/session';
import { uniqueSlug } from '../lib/identifiers';
import { writeAudit } from '../lib/audit';
import { createNotification, notifyStaff } from '../lib/notifications';
import { ACHIEVEMENT_CODES, awardAchievement } from '../lib/achievements';

export const challengesRouter = Router();
export const adminChallengesRouter = Router();

function serializeChallenge(
  challenge: Prisma.ChallengeGetPayload<{ include: { _count: { select: { submissions: true } } } }>,
  mySubmission?: {
    status: string;
    repoUrl: string | null;
    fileUrl: string | null;
    submittedAt: Date;
  } | null,
) {
  return {
    id: challenge.id,
    slug: challenge.slug,
    title: challenge.title,
    description: challenge.description,
    difficulty: challenge.difficulty,
    category: challenge.category,
    languages: challenge.languages,
    inputOutputExamples: challenge.inputOutputExamples,
    constraints: challenge.constraints,
    deadline: challenge.deadline?.toISOString() ?? null,
    points: challenge.points,
    type: challenge.type,
    status: challenge.status,
    submissionCount: challenge._count.submissions,
    createdAt: challenge.createdAt.toISOString(),
    mySubmission: mySubmission
      ? {
          status: mySubmission.status,
          repoUrl: mySubmission.repoUrl,
          fileUrl: mySubmission.fileUrl,
          submittedAt: mySubmission.submittedAt.toISOString(),
        }
      : null,
  };
}

async function loadChallenge(idOrSlug: string) {
  const challenge = await prisma.challenge.findFirst({
    where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    include: { _count: { select: { submissions: true } } },
  });
  if (!challenge) throw notFound('Challenge not found.');
  return challenge;
}

function isOpen(challenge: { status: string; deadline: Date | null }): boolean {
  if (challenge.status !== 'OPEN') return false;
  return !challenge.deadline || challenge.deadline.getTime() > Date.now();
}

challengesRouter.get(
  '/',
  requireMember,
  asyncHandler(async (req, res) => {
    const query = parseInput(challengeQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);
    const staff = isStaff(req.auth!);

    const where: Prisma.ChallengeWhereInput = {
      ...(staff ? {} : { status: { in: ['OPEN', 'CLOSED'] } }),
      ...(query.status && (staff || query.status !== 'DRAFT') ? { status: query.status } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { description: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, challenges] = await Promise.all([
      prisma.challenge.count({ where }),
      prisma.challenge.findMany({
        where,
        include: { _count: { select: { submissions: true } } },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
    ]);

    const submissions = await prisma.challengeSubmission.findMany({
      where: {
        userId: req.auth!.userId,
        challengeId: { in: challenges.map((challenge) => challenge.id) },
      },
      select: { challengeId: true, status: true, repoUrl: true, fileUrl: true, submittedAt: true },
    });
    const submissionByChallenge = new Map(
      submissions.map((submission) => [submission.challengeId, submission]),
    );

    res.json({
      data: challenges.map((challenge) =>
        serializeChallenge(challenge, submissionByChallenge.get(challenge.id)),
      ),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

challengesRouter.get(
  '/leaderboard',
  requireMember,
  asyncHandler(async (_req, res) => {
    const accepted = await prisma.challengeSubmission.findMany({
      where: { status: 'ACCEPTED', review: { isNot: null } },
      include: {
        user: { select: { id: true, fullName: true, profile: { select: { avatarUrl: true } } } },
        challenge: { select: { title: true, points: true } },
        review: { select: { score: true } },
      },
    });

    const totals = new Map<
      string,
      { userId: string; fullName: string; avatarUrl: string | null; score: number; solved: number }
    >();
    for (const submission of accepted) {
      if (!submission.review) continue;
      const current = totals.get(submission.userId) ?? {
        userId: submission.userId,
        fullName: submission.user.fullName,
        avatarUrl: submission.user.profile?.avatarUrl ?? null,
        score: 0,
        solved: 0,
      };
      current.score += submission.review.score;
      current.solved += 1;
      totals.set(submission.userId, current);
    }

    const entries = [...totals.values()]
      .sort((a, b) => b.score - a.score || b.solved - a.solved)
      .slice(0, 50);
    res.json({ data: entries.map((entry, index) => ({ ...entry, rank: index + 1 })) });
  }),
);

challengesRouter.get(
  '/:challengeId',
  requireMember,
  asyncHandler(async (req, res) => {
    const challenge = await loadChallenge(req.params.challengeId);
    if (challenge.status === 'DRAFT' && !isStaff(req.auth!)) {
      throw notFound('Challenge not found.');
    }

    const submission = await prisma.challengeSubmission.findUnique({
      where: { challengeId_userId: { challengeId: challenge.id, userId: req.auth!.userId } },
      include: { review: { select: { score: true, feedback: true, reviewedAt: true } } },
    });

    res.json({
      data: {
        ...serializeChallenge(challenge, submission),
        isOpen: isOpen(challenge),
        automatedConfig: isStaff(req.auth!) ? challenge.automatedConfig : null,
        mySubmission: submission
          ? {
              id: submission.id,
              status: submission.status,
              repoUrl: submission.repoUrl,
              fileUrl: submission.fileUrl,
              answerText: submission.answerText,
              submittedAt: submission.submittedAt.toISOString(),
              review: submission.review
                ? {
                    score: submission.review.score,
                    feedback: submission.review.feedback,
                    reviewedAt: submission.review.reviewedAt.toISOString(),
                  }
                : null,
            }
          : null,
      },
    });
  }),
);

challengesRouter.post(
  '/:challengeId/submissions',
  requireMember,
  asyncHandler(async (req, res) => {
    const data = parseInput(submissionSchema, req.body);
    const challenge = await loadChallenge(req.params.challengeId);
    if (!isOpen(challenge)) {
      throw conflict('Submissions are closed for this challenge.', 'SUBMISSIONS_CLOSED');
    }

    const existing = await prisma.challengeSubmission.findUnique({
      where: { challengeId_userId: { challengeId: challenge.id, userId: req.auth!.userId } },
      include: { review: true },
    });
    if (existing?.review) {
      throw conflict(
        'Your submission has already been reviewed and cannot be changed.',
        'SUBMISSION_REVIEWED',
      );
    }
    if (existing && existing.status === 'UNDER_REVIEW') {
      throw conflict('Your submission is currently under review.', 'SUBMISSION_UNDER_REVIEW');
    }

    const submission = await prisma.$transaction(async (tx) => {
      const saved = await tx.challengeSubmission.upsert({
        where: { challengeId_userId: { challengeId: challenge.id, userId: req.auth!.userId } },
        create: {
          challengeId: challenge.id,
          userId: req.auth!.userId,
          repoUrl: data.repoUrl || null,
          fileUrl: data.fileUrl || null,
          answerText: data.answerText || null,
          status: 'SUBMITTED',
        },
        update: {
          repoUrl: data.repoUrl || null,
          fileUrl: data.fileUrl || null,
          answerText: data.answerText || null,
          status: 'SUBMITTED',
        },
      });
      await notifyStaff(tx, {
        type: 'CHALLENGE',
        title: 'New challenge submission',
        body: `${req.auth!.fullName} submitted an entry for “${challenge.title}”.`,
        link: '/admin/challenges',
      });
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'challenge.submitted',
        targetType: 'ChallengeSubmission',
        targetId: saved.id,
        metadata: { challengeId: challenge.id },
        req,
      });
      return saved;
    });

    res.status(201).json({
      data: {
        id: submission.id,
        status: submission.status,
        message: 'Submission saved. Reviewers will grade it shortly.',
      },
    });
  }),
);

/* ------------------------------------------------------------------ */
/* Admin challenge management                                          */
/* ------------------------------------------------------------------ */

adminChallengesRouter.get(
  '/',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(challengeQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.ChallengeWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.difficulty ? { difficulty: query.difficulty } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { category: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, challenges] = await Promise.all([
      prisma.challenge.count({ where }),
      prisma.challenge.findMany({
        where,
        include: { _count: { select: { submissions: true } } },
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: challenges.map((challenge) => serializeChallenge(challenge)),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminChallengesRouter.get(
  '/submissions',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const query = parseInput(submissionQuerySchema, req.query);
    const { page, pageSize, skip, take } = getPageParams(query);

    const where: Prisma.ChallengeSubmissionWhereInput = {
      ...(query.challengeId ? { challengeId: query.challengeId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { user: { fullName: { contains: query.q, mode: 'insensitive' } } },
              { challenge: { title: { contains: query.q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [total, submissions] = await Promise.all([
      prisma.challengeSubmission.count({ where }),
      prisma.challengeSubmission.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          challenge: { select: { id: true, title: true, points: true } },
          review: { select: { score: true, feedback: true, reviewedAt: true } },
        },
        orderBy: { submittedAt: 'desc' },
        skip,
        take,
      }),
    ]);

    res.json({
      data: submissions.map((submission) => ({
        id: submission.id,
        status: submission.status,
        repoUrl: submission.repoUrl,
        fileUrl: submission.fileUrl,
        answerText: submission.answerText,
        submittedAt: submission.submittedAt.toISOString(),
        user: submission.user,
        challenge: submission.challenge,
        review: submission.review
          ? {
              score: submission.review.score,
              feedback: submission.review.feedback,
              reviewedAt: submission.review.reviewedAt.toISOString(),
            }
          : null,
      })),
      meta: buildPageMeta(total, page, pageSize),
    });
  }),
);

adminChallengesRouter.post(
  '/',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(createChallengeSchema, req.body);
    const slug =
      data.slug ??
      (await uniqueSlug(data.title, async (candidate) => {
        const existing = await prisma.challenge.findUnique({
          where: { slug: candidate },
          select: { id: true },
        });
        return Boolean(existing);
      }));

    const challenge = await prisma.challenge.create({
      data: {
        slug,
        title: data.title,
        description: data.description,
        difficulty: data.difficulty,
        category: data.category,
        languages: data.languages,
        inputOutputExamples: data.inputOutputExamples || null,
        constraints: data.constraints || null,
        deadline: data.deadline ? new Date(data.deadline) : null,
        points: data.points,
        type: data.type,
        status: data.status,
        automatedConfig: data.automatedConfig || null,
        createdById: req.auth!.userId,
      },
    });

    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'challenge.created',
      targetType: 'Challenge',
      targetId: challenge.id,
      metadata: { title: challenge.title },
      req,
    });

    res
      .status(201)
      .json({ data: { id: challenge.id, slug: challenge.slug, message: 'Challenge created.' } });
  }),
);

adminChallengesRouter.patch(
  '/:challengeId',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(updateChallengeSchema, req.body);
    const challenge = await loadChallenge(req.params.challengeId);

    await prisma.challenge.update({
      where: { id: challenge.id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.slug !== undefined && data.slug ? { slug: data.slug } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
        ...(data.category !== undefined ? { category: data.category } : {}),
        ...(data.languages !== undefined ? { languages: data.languages } : {}),
        ...(data.inputOutputExamples !== undefined
          ? { inputOutputExamples: data.inputOutputExamples || null }
          : {}),
        ...(data.constraints !== undefined ? { constraints: data.constraints || null } : {}),
        ...(data.deadline !== undefined
          ? { deadline: data.deadline ? new Date(data.deadline) : null }
          : {}),
        ...(data.points !== undefined ? { points: data.points } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.automatedConfig !== undefined
          ? { automatedConfig: data.automatedConfig || null }
          : {}),
      },
    });

    res.json({ data: { message: 'Challenge updated.' } });
  }),
);

adminChallengesRouter.delete(
  '/:challengeId',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const challenge = await loadChallenge(req.params.challengeId);
    if (challenge._count.submissions > 0) {
      throw conflict(
        'Close this challenge instead of deleting it; submissions already exist.',
        'CHALLENGE_HAS_SUBMISSIONS',
      );
    }
    await prisma.challenge.delete({ where: { id: challenge.id } });
    await writeAudit(prisma, {
      actorId: req.auth!.userId,
      action: 'challenge.deleted',
      targetType: 'Challenge',
      targetId: challenge.id,
      metadata: { title: challenge.title },
      req,
    });
    res.json({ data: { message: 'Challenge deleted.' } });
  }),
);

adminChallengesRouter.post(
  '/submissions/:submissionId/review',
  requirePermission('challenges:manage'),
  asyncHandler(async (req, res) => {
    const data = parseInput(reviewSubmissionSchema, req.body);
    const submission = await prisma.challengeSubmission.findUnique({
      where: { id: req.params.submissionId },
      include: { challenge: true, review: true },
    });
    if (!submission) throw notFound('Submission not found.');
    if (submission.review) {
      throw conflict('This submission has already been reviewed.', 'SUBMISSION_REVIEWED');
    }
    if (data.score > submission.challenge.points) {
      throw conflict('Score cannot exceed the challenge points.', 'SCORE_TOO_HIGH');
    }

    await prisma.$transaction(async (tx) => {
      await tx.challengeReview.create({
        data: {
          submissionId: submission.id,
          reviewerId: req.auth!.userId,
          score: data.score,
          feedback: data.feedback || null,
        },
      });
      await tx.challengeSubmission.update({
        where: { id: submission.id },
        data: { status: data.status },
      });
      await createNotification(tx, {
        userId: submission.userId,
        type: 'CHALLENGE',
        title: data.status === 'ACCEPTED' ? 'Challenge accepted' : 'Challenge submission reviewed',
        body:
          data.status === 'ACCEPTED'
            ? `You earned ${data.score} points for “${submission.challenge.title}”.`
            : `Your submission for “${submission.challenge.title}” was not accepted.${data.feedback ? ` Feedback: ${data.feedback}` : ''}`,
        link: `/app/challenges/${submission.challenge.slug}`,
      });
      if (data.status === 'ACCEPTED') {
        await awardAchievement(
          tx,
          submission.userId,
          ACHIEVEMENT_CODES.CHALLENGE,
          submission.challenge.title,
        );
      }
      await writeAudit(tx, {
        actorId: req.auth!.userId,
        action: 'challenge.submission.reviewed',
        targetType: 'ChallengeSubmission',
        targetId: submission.id,
        metadata: { status: data.status, score: data.score },
        req,
      });
    });

    res.json({ data: { message: 'Review saved.' } });
  }),
);
