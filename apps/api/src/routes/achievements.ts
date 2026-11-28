import { Router } from 'express';
import { prisma } from '../db';
import { asyncHandler } from '../lib/http';
import { requireMember } from '../middleware/session';

export const achievementsRouter = Router();

achievementsRouter.get(
  '/',
  requireMember,
  asyncHandler(async (req, res) => {
    const [definitions, earned] = await Promise.all([
      prisma.achievement.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.userAchievement.findMany({
        where: { userId: req.auth!.userId },
        include: { achievement: true },
        orderBy: { awardedAt: 'desc' },
      }),
    ]);

    const earnedByAchievement = new Map(earned.map((entry) => [entry.achievementId, entry]));

    res.json({
      data: definitions.map((definition) => {
        const award = earnedByAchievement.get(definition.id);
        return {
          id: definition.id,
          code: definition.code,
          title: definition.title,
          description: definition.description,
          icon: definition.icon,
          earnedAt: award?.awardedAt.toISOString() ?? null,
          note: award?.note ?? null,
        };
      }),
      meta: { earned: earned.length, total: definitions.length },
    });
  }),
);
