import { randomBytes, createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { prisma } from '../db';
import { config } from '../config';
import { getClientMeta } from './http';

const dummyHash = bcrypt.hashSync('spec-timing-equalization-placeholder', 10);

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, config.bcryptRounds);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function burnPasswordComparison(password: string): Promise<void> {
  await bcrypt.compare(password, dummyHash);
}

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(`${config.session.secret}:${ip}`).digest('hex').slice(0, 32);
}

export function sessionExpiry(): Date {
  return new Date(Date.now() + config.session.ttlDays * 24 * 60 * 60 * 1000);
}

export function setSessionCookie(res: Response, rawToken: string, expiresAt: Date): void {
  res.cookie(config.session.cookieName, rawToken, {
    httpOnly: true,
    secure: config.session.cookieSecure,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(config.session.cookieName, {
    httpOnly: true,
    secure: config.session.cookieSecure,
    sameSite: 'lax',
    path: '/',
  });
}

export async function createSession(req: Request, res: Response, userId: string): Promise<string> {
  const raw = randomToken();
  const expiresAt = sessionExpiry();
  const meta = getClientMeta(req);
  await prisma.session.create({
    data: {
      tokenHash: hashToken(raw),
      userId,
      expiresAt,
      ipHash: hashIp(meta.ip),
      userAgent: meta.userAgent,
    },
  });
  setSessionCookie(res, raw, expiresAt);
  return raw;
}

export async function destroyCurrentSession(req: Request, res: Response): Promise<void> {
  if (req.auth?.sessionId) {
    await prisma.session.deleteMany({ where: { id: req.auth.sessionId } });
  }
  clearSessionCookie(res);
}

export async function revokeAllSessions(userId: string): Promise<void> {
  await prisma.session.deleteMany({ where: { userId } });
}
