import type { NextFunction, Request, Response } from 'express';
import { hasPermission, roleAtLeast, type Permission, type Role } from '@spec/shared';
import { prisma } from '../db';
import { config } from '../config';
import { hashToken, setSessionCookie, sessionExpiry } from '../lib/auth';
import { forbidden, unauthorized } from '../lib/errors';
import type { AuthContext } from '../lib/auth-context';

const TOUCH_INTERVAL_MS = 60 * 60 * 1000;

export async function loadSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const raw = req.cookies?.[config.session.cookieName] as string | undefined;
    if (!raw) return next();

    const session = await prisma.session.findUnique({
      where: { tokenHash: hashToken(raw) },
      include: {
        user: { include: { profile: { select: { avatarUrl: true, visibility: true } } } },
      },
    });

    if (!session) {
      res.clearCookie(config.session.cookieName, { path: '/' });
      return next();
    }

    if (session.expiresAt.getTime() < Date.now() || session.user.status !== 'ACTIVE') {
      await prisma.session.deleteMany({ where: { id: session.id } });
      res.clearCookie(config.session.cookieName, { path: '/' });
      return next();
    }

    const auth: AuthContext = {
      userId: session.userId,
      sessionId: session.id,
      role: session.user.role,
      membershipStatus: session.user.membershipStatus,
      status: session.user.status,
      emailVerified: Boolean(session.user.emailVerifiedAt),
      email: session.user.email,
      fullName: session.user.fullName,
      avatarUrl: session.user.profile?.avatarUrl ?? null,
      profileVisibility: session.user.profile?.visibility ?? 'MEMBERS',
    };
    req.auth = auth;

    if (Date.now() - session.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
      const expiresAt = sessionExpiry();
      await prisma.session.update({
        where: { id: session.id },
        data: { lastUsedAt: new Date(), expiresAt },
      });
      setSessionCookie(res, raw, expiresAt);
    }

    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(unauthorized());
  next();
}

export function requireVerified(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(unauthorized());
  if (!req.auth.emailVerified)
    return next(forbidden('Verify your email address first.', 'EMAIL_UNVERIFIED'));
  next();
}

export function requireMember(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) return next(unauthorized());
  if (!req.auth.emailVerified)
    return next(forbidden('Verify your email address first.', 'EMAIL_UNVERIFIED'));
  if (
    req.auth.membershipStatus !== 'APPROVED' &&
    req.auth.role !== 'ADMIN' &&
    req.auth.role !== 'SUPER_ADMIN'
  ) {
    return next(
      forbidden('Your membership application is still being reviewed.', 'MEMBERSHIP_PENDING'),
    );
  }
  next();
}

export function requireRole(minimum: Role) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(unauthorized());
    if (!roleAtLeast(req.auth.role, minimum)) return next(forbidden());
    next();
  };
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) return next(unauthorized());
    if (!hasPermission(req.auth.role, permission)) return next(forbidden());
    next();
  };
}

export function isStaff(auth: AuthContext): boolean {
  return auth.role === 'ADMIN' || auth.role === 'SUPER_ADMIN';
}
