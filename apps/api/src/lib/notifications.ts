import type { NotificationType, Role } from '@spec/shared';
import type { DbClient } from '../db';

export interface NotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  link?: string | null;
}

export async function createNotification(
  client: DbClient,
  input: NotificationInput,
): Promise<void> {
  await client.notification.create({
    data: {
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
    },
  });
}

export async function notifyMany(
  client: DbClient,
  userIds: string[],
  input: Omit<NotificationInput, 'userId'>,
): Promise<void> {
  if (userIds.length === 0) return;
  await client.notification.createMany({
    data: userIds.map((userId) => ({
      userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
    })),
  });
}

export async function notifyStaff(
  client: DbClient,
  input: Omit<NotificationInput, 'userId'>,
  excludeUserId?: string,
): Promise<void> {
  const staff = await client.user.findMany({
    where: {
      role: { in: ['ADMIN', 'SUPER_ADMIN'] as Role[] },
      status: 'ACTIVE',
      ...(excludeUserId ? { id: { not: excludeUserId } } : {}),
    },
    select: { id: true },
  });
  await notifyMany(
    client,
    staff.map((s) => s.id),
    input,
  );
}

export async function notifyRole(
  client: DbClient,
  roles: Role[],
  input: Omit<NotificationInput, 'userId'>,
): Promise<void> {
  const users = await client.user.findMany({
    where: { role: { in: roles }, status: 'ACTIVE' },
    select: { id: true },
  });
  await notifyMany(
    client,
    users.map((u) => u.id),
    input,
  );
}
