import { Router } from 'express';
import { applyMembershipSchema } from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, parseInput } from '../lib/http';
import { conflict } from '../lib/errors';
import { requireAuth } from '../middleware/session';
import { notifyStaff } from '../lib/notifications';
import { writeAudit } from '../lib/audit';

export const membershipsRouter = Router();

membershipsRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const applications = await prisma.membershipApplication.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { submittedAt: 'desc' },
      include: { reviewedBy: { select: { fullName: true } } },
    });

    res.json({
      data: {
        status: req.auth!.membershipStatus,
        current: applications[0]
          ? {
              id: applications[0].id,
              status: applications[0].status,
              note: applications[0].note,
              decisionNote: applications[0].decisionNote,
              submittedAt: applications[0].submittedAt.toISOString(),
              reviewedAt: applications[0].reviewedAt?.toISOString() ?? null,
              reviewedBy: applications[0].reviewedBy?.fullName ?? null,
            }
          : null,
        history: applications.map((application) => ({
          id: application.id,
          status: application.status,
          note: application.note,
          decisionNote: application.decisionNote,
          submittedAt: application.submittedAt.toISOString(),
          reviewedAt: application.reviewedAt?.toISOString() ?? null,
          reviewedBy: application.reviewedBy?.fullName ?? null,
        })),
      },
    });
  }),
);

membershipsRouter.post(
  '/apply',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseInput(applyMembershipSchema, req.body);
    const userId = req.auth!.userId;

    if (req.auth!.membershipStatus === 'APPROVED') {
      throw conflict('You are already an approved member.', 'ALREADY_MEMBER');
    }
    if (req.auth!.membershipStatus === 'PENDING') {
      throw conflict('Your application is already under review.', 'APPLICATION_PENDING');
    }

    const profile = await prisma.userProfile.findUnique({ where: { userId } });
    if (!profile)
      throw conflict('Complete your profile before applying for membership.', 'PROFILE_INCOMPLETE');

    await prisma.$transaction(async (tx) => {
      await tx.membershipApplication.create({
        data: { userId, note: data.note || null, status: 'PENDING' },
      });
      await tx.user.update({ where: { id: userId }, data: { membershipStatus: 'PENDING' } });
      await notifyStaff(tx, {
        type: 'MEMBERSHIP',
        title: 'Membership application resubmitted',
        body: `${req.auth!.fullName} submitted a new membership application.`,
        link: '/admin/applications',
      });
      await writeAudit(tx, {
        actorId: userId,
        action: 'membership.applied',
        targetType: 'User',
        targetId: userId,
        req,
      });
    });

    res.status(201).json({
      data: { message: 'Application submitted. Club administrators will review it shortly.' },
    });
  }),
);
