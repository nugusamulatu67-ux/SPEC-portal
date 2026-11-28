import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config';
import { prisma } from './db';
import { securityHeaders, originGuard, requestLogger } from './middleware/security';
import { loadSession } from './middleware/session';
import { generalLimiter } from './middleware/rate-limit';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { dashboardRouter } from './routes/dashboard';
import { uploadsRouter } from './routes/uploads';
import { membershipsRouter } from './routes/memberships';
import { eventsRouter } from './routes/events';
import { projectsRouter, adminProjectsRouter } from './routes/projects';
import { learningRouter, adminLearningRouter } from './routes/learning';
import { challengesRouter, adminChallengesRouter } from './routes/challenges';
import { discussionsRouter, adminDiscussionsRouter } from './routes/discussions';
import { opportunitiesRouter, adminOpportunitiesRouter } from './routes/opportunities';
import { notificationsRouter } from './routes/notifications';
import { achievementsRouter } from './routes/achievements';
import {
  announcementsRouter,
  certificatesRouter,
  publicRouter,
  adminContentRouter,
} from './routes/content';
import { adminMembersRouter } from './routes/admin-members';
import { adminRouter } from './routes/admin';

const here = path.dirname(fileURLToPath(import.meta.url));

export function resolveWebDist(): string | null {
  const candidates = [
    process.env.WEB_DIST_DIR,
    path.resolve(process.cwd(), '../web/dist'),
    path.resolve(process.cwd(), 'apps/web/dist'),
    path.resolve(here, '../../web/dist'),
  ]
    .filter((candidate): candidate is string => Boolean(candidate))
    .map((candidate) => path.resolve(candidate));

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) return candidate;
  }
  return null;
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(securityHeaders);
  app.use(requestLogger);
  app.use(originGuard);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      version: config.version,
      uptime: process.uptime(),
      environment: config.env,
    });
  });

  app.get('/api/health/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable', message: 'Database is not reachable.' });
    }
  });

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));
  app.use(cookieParser());
  app.use(loadSession);

  app.use('/api', generalLimiter);

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/uploads', uploadsRouter);
  app.use('/api/memberships', membershipsRouter);
  app.use('/api/events', eventsRouter);
  app.use('/api/projects', projectsRouter);
  app.use('/api/learning', learningRouter);
  app.use('/api/challenges', challengesRouter);
  app.use('/api/discussions', discussionsRouter);
  app.use('/api/opportunities', opportunitiesRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/achievements', achievementsRouter);
  app.use('/api/announcements', announcementsRouter);
  app.use('/api/certificates', certificatesRouter);
  app.use('/api/public', publicRouter);

  app.use('/api/admin', adminMembersRouter);
  app.use('/api/admin/projects', adminProjectsRouter);
  app.use('/api/admin/learning', adminLearningRouter);
  app.use('/api/admin/challenges', adminChallengesRouter);
  app.use('/api/admin/discussions', adminDiscussionsRouter);
  app.use('/api/admin/opportunities', adminOpportunitiesRouter);
  app.use('/api/admin', adminContentRouter);
  app.use('/api/admin', adminRouter);

  if (config.storage.provider === 'local') {
    const uploadsDir = path.resolve(process.cwd(), 'uploads');
    app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', fallthrough: false }));
  }

  const webDist = resolveWebDist();
  if (webDist) {
    app.use(
      express.static(webDist, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      }),
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
      res.sendFile(path.join(webDist, 'index.html'));
    });
  }

  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
