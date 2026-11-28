import type { DbClient } from '../db';
import { logger } from '../logger';
import { createNotification } from './notifications';

export const ACHIEVEMENT_CODES = {
  FIRST_EVENT: 'FIRST_EVENT_ATTENDED',
  FIRST_LESSON: 'FIRST_LESSON_COMPLETED',
  FIRST_PROJECT: 'FIRST_PROJECT_COMPLETED',
  HACKATHON: 'HACKATHON_PARTICIPANT',
  WORKSHOP: 'WORKSHOP_COMPLETED',
  CHALLENGE: 'CHALLENGE_ACCEPTED',
} as const;

export type AchievementCode = (typeof ACHIEVEMENT_CODES)[keyof typeof ACHIEVEMENT_CODES];

export async function awardAchievement(
  client: DbClient,
  userId: string,
  code: AchievementCode,
  note?: string,
): Promise<boolean> {
  const achievement = await client.achievement.findUnique({ where: { code } });
  if (!achievement) {
    logger.warn({ code }, 'Achievement definition is missing; skipping award');
    return false;
  }

  const existing = await client.userAchievement.findUnique({
    where: { userId_achievementId: { userId, achievementId: achievement.id } },
  });
  if (existing) return false;

  await client.userAchievement.create({
    data: { userId, achievementId: achievement.id, note: note ?? null },
  });
  await createNotification(client, {
    userId,
    type: 'SYSTEM',
    title: 'Achievement unlocked',
    body: `You earned “${achievement.title}”.`,
    link: '/app/achievements',
  });
  return true;
}
