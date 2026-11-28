import { Router } from 'express';
import { notificationReadSchema } from '@spec/shared';
import { prisma } from '../db';
import { asyncHandler, parseInput } from '../lib/http';
import { notFound } from '../lib/errors';
import { requireAuth } from '../middleware/session';

export const notificationsRouter = Router();

notificationsRouter.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.auth!.userId },
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.notification.count({ where: { userId: req.auth!.userId, readAt: null } }),
    ]);

    res.json({
      data: notifications.map((notification) => ({
        id: notification.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
        link: notification.link,
        readAt: notification.readAt?.toISOString() ?? null,
        createdAt: notification.createdAt.toISOString(),
      })),
      meta: { unreadCount },
    });
  }),
);

notificationsRouter.post(
  '/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseInput(notificationReadSchema, req.body);

    if (data.all) {
      await prisma.notification.updateMany({
        where: { userId: req.auth!.userId, readAt: null },
        data: { readAt: new Date() },
      });
    } else if (data.ids && data.ids.length > 0) {
      await prisma.notification.updateMany({
        where: { userId: req.auth!.userId, id: { in: data.ids }, readAt: null },
        data: { readAt: new Date() },
      });
    }

    const unreadCount = await prisma.notification.count({
      where: { userId: req.auth!.userId, readAt: null },
    });
    res.json({ data: { unreadCount } });
  }),
);

notificationsRouter.delete(
  '/:notificationId',
  requireAuth,
  asyncHandler(async (req, res) => {
    const notification = await prisma.notification.findFirst({
      where: { id: req.params.notificationId, userId: req.auth!.userId },
      select: { id: true },
    });
    if (!notification) throw notFound('Notification not found.');
    await prisma.notification.delete({ where: { id: notification.id } });
    res.json({ data: { message: 'Notification dismissed.' } });
  }),
);
