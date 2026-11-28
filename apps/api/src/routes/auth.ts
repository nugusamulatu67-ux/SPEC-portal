import { Router } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@spec/shared';
import { prisma } from '../db';
import { config } from '../config';
import { asyncHandler, getClientMeta, parseInput } from '../lib/http';
import { conflict, forbidden, unauthorized, badRequest } from '../lib/errors';
import {
  burnPasswordComparison,
  clearSessionCookie,
  createSession,
  destroyCurrentSession,
  hashPassword,
  hashToken,
  randomToken,
  revokeAllSessions,
  verifyPassword,
} from '../lib/auth';
import { toAuthUser } from '../lib/auth-context';
import { passwordResetEmail, sendEmail, verificationEmail } from '../lib/mailer';
import { notifyStaff } from '../lib/notifications';
import { writeAudit } from '../lib/audit';
import { hashIp } from '../lib/auth';
import { authLimiter, loginLimiter } from '../middleware/rate-limit';
import { requireAuth } from '../middleware/session';
import { logger } from '../logger';

export const authRouter = Router();

function verificationUrl(token: string): string {
  return `${config.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
}

function resetUrl(token: string): string {
  return `${config.appUrl}/reset-password?token=${encodeURIComponent(token)}`;
}

async function issueVerificationToken(userId: string): Promise<string> {
  const raw = randomToken();
  await prisma.emailVerificationToken.deleteMany({ where: { userId, usedAt: null } });
  await prisma.emailVerificationToken.create({
    data: {
      tokenHash: hashToken(raw),
      userId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  return raw;
}

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const data = parseInput(registerSchema, req.body);

    const [department, academicYear] = await Promise.all([
      prisma.department.findFirst({ where: { id: data.departmentId, active: true } }),
      prisma.academicYear.findFirst({ where: { id: data.academicYearId, active: true } }),
    ]);
    if (!department) throw badRequest('Select a valid department.', 'INVALID_DEPARTMENT');
    if (!academicYear) throw badRequest('Select a valid academic year.', 'INVALID_ACADEMIC_YEAR');

    const existing = await prisma.user.findUnique({ where: { email: data.email } });
    if (existing) {
      throw conflict(
        'An account with this email already exists. Try signing in instead.',
        'EMAIL_IN_USE',
      );
    }
    const studentConflict = await prisma.userProfile.findUnique({
      where: { studentId: data.studentId },
    });
    if (studentConflict) {
      throw conflict(
        'That student ID is already registered. Contact club administration if this is a mistake.',
        'STUDENT_ID_IN_USE',
      );
    }

    const passwordHash = await hashPassword(data.password);
    const rawToken = randomToken();

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: data.email,
          passwordHash,
          fullName: data.fullName,
          role: 'MEMBER',
          membershipStatus: 'PENDING',
          profile: {
            create: {
              studentId: data.studentId,
              departmentId: data.departmentId,
              academicYearId: data.academicYearId,
              programmingInterests: data.programmingInterests,
              experienceLevel: data.experienceLevel,
            },
          },
        },
      });
      await tx.membershipApplication.create({ data: { userId: created.id } });
      await tx.emailVerificationToken.create({
        data: {
          tokenHash: hashToken(rawToken),
          userId: created.id,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      });
      await notifyStaff(tx, {
        type: 'MEMBERSHIP',
        title: 'New membership application',
        body: `${created.fullName} submitted a membership application.`,
        link: '/admin/applications',
      });
      return created;
    });

    const link = verificationUrl(rawToken);
    const mail = verificationEmail(user.fullName, link);
    await sendEmail({ ...mail, to: user.email });

    res.status(201).json({
      data: {
        message: 'Account created. Check your email to verify your address before signing in.',
        ...(config.exposeDevAuthLinks ? { devVerificationUrl: link } : {}),
      },
    });
  }),
);

authRouter.post(
  '/verify-email',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { token } = parseInput(verifyEmailSchema, req.body);
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { include: { profile: true } } },
    });

    if (!record) throw badRequest('This verification link is invalid.', 'INVALID_TOKEN');
    if (record.usedAt)
      throw badRequest('This verification link has already been used.', 'TOKEN_USED');
    if (record.expiresAt.getTime() < Date.now()) {
      throw badRequest('This verification link has expired. Request a new one.', 'TOKEN_EXPIRED');
    }
    if (record.user.status === 'SUSPENDED') throw forbidden('This account is unavailable.');

    await prisma.$transaction(async (tx) => {
      await tx.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      if (!record.user.emailVerifiedAt) {
        await tx.user.update({
          where: { id: record.userId },
          data: { emailVerifiedAt: new Date() },
        });
      }
    });

    if (req.auth?.sessionId) {
      await prisma.session.deleteMany({ where: { id: req.auth.sessionId } });
    }
    await createSession(req, res, record.user.id);

    const fresh = await prisma.user.findUniqueOrThrow({
      where: { id: record.user.id },
      include: { profile: true },
    });
    res.json({ data: { user: toAuthUser(fresh) } });
  }),
);

authRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const data = parseInput(loginSchema, req.body);
    const user = await prisma.user.findUnique({
      where: { email: data.email },
      include: { profile: true },
    });

    if (!user) {
      await burnPasswordComparison(data.password);
      throw unauthorized('Incorrect email or password.', 'INVALID_CREDENTIALS');
    }

    const passwordOk = await verifyPassword(data.password, user.passwordHash);
    if (!passwordOk) {
      throw unauthorized('Incorrect email or password.', 'INVALID_CREDENTIALS');
    }
    if (user.status === 'SUSPENDED') {
      throw forbidden(
        'This account is unavailable. Contact club administration.',
        'ACCOUNT_SUSPENDED',
      );
    }
    if (!user.emailVerifiedAt) {
      throw forbidden(
        'Verify your email address before signing in. You can request a new link below.',
        'EMAIL_UNVERIFIED',
      );
    }

    if (req.auth?.sessionId) {
      await prisma.session.deleteMany({ where: { id: req.auth.sessionId } });
    }
    await createSession(req, res, user.id);

    const meta = getClientMeta(req);
    logger.info({ userId: user.id, ipHash: hashIp(meta.ip) }, 'User signed in');
    res.json({ data: { user: toAuthUser(user) } });
  }),
);

authRouter.post(
  '/logout',
  asyncHandler(async (req, res) => {
    await destroyCurrentSession(req, res);
    res.json({ data: { success: true } });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { profile: true },
    });
    if (!user || user.status !== 'ACTIVE') {
      clearSessionCookie(res);
      throw unauthorized();
    }
    res.json({ data: { user: toAuthUser(user) } });
  }),
);

authRouter.post(
  '/forgot-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = parseInput(forgotPasswordSchema, req.body);
    const genericMessage =
      'If an account with that email exists, a password reset link has been sent.';

    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.status === 'ACTIVE') {
      const raw = randomToken();
      await prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } });
      await prisma.passwordResetToken.create({
        data: {
          tokenHash: hashToken(raw),
          userId: user.id,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      });
      const link = resetUrl(raw);
      const mail = passwordResetEmail(user.fullName, link);
      await sendEmail({ ...mail, to: user.email });
      if (config.exposeDevAuthLinks) {
        res.json({ data: { message: genericMessage, devResetUrl: link } });
        return;
      }
    }

    res.json({ data: { message: genericMessage } });
  }),
);

authRouter.post(
  '/reset-password',
  authLimiter,
  asyncHandler(async (req, res) => {
    const data = parseInput(resetPasswordSchema, req.body);
    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(data.token) },
    });
    if (!record) throw badRequest('This reset link is invalid.', 'INVALID_TOKEN');
    if (record.usedAt) throw badRequest('This reset link has already been used.', 'TOKEN_USED');
    if (record.expiresAt.getTime() < Date.now()) {
      throw badRequest('This reset link has expired. Request a new one.', 'TOKEN_EXPIRED');
    }

    const passwordHash = await hashPassword(data.password);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      });
      await tx.session.deleteMany({ where: { userId: record.userId } });
    });

    clearSessionCookie(res);
    await writeAudit(prisma, {
      actorId: record.userId,
      action: 'auth.password_reset',
      targetType: 'User',
      targetId: record.userId,
      req,
    });
    res.json({ data: { message: 'Password updated. Sign in with your new password.' } });
  }),
);

authRouter.post(
  '/resend-verification',
  authLimiter,
  asyncHandler(async (req, res) => {
    const { email } = parseInput(resendVerificationSchema, req.body);
    const genericMessage =
      'If that account exists and still needs verification, a new verification link has been sent.';

    const user = await prisma.user.findUnique({ where: { email } });
    if (user && user.status === 'ACTIVE' && !user.emailVerifiedAt) {
      const raw = await issueVerificationToken(user.id);
      const link = verificationUrl(raw);
      const mail = verificationEmail(user.fullName, link);
      await sendEmail({ ...mail, to: user.email });
      if (config.exposeDevAuthLinks) {
        res.json({ data: { message: genericMessage, devVerificationUrl: link } });
        return;
      }
    }

    res.json({ data: { message: genericMessage } });
  }),
);

authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseInput(changePasswordSchema, req.body);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: req.auth!.userId } });
    const ok = await verifyPassword(data.currentPassword, user.passwordHash);
    if (!ok) throw badRequest('Your current password is incorrect.', 'INVALID_PASSWORD');

    const passwordHash = await hashPassword(data.newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await revokeAllSessions(user.id);
    clearSessionCookie(res);
    await writeAudit(prisma, {
      actorId: user.id,
      action: 'auth.password_changed',
      targetType: 'User',
      targetId: user.id,
      req,
    });
    res.json({ data: { message: 'Password changed. Sign in again with your new password.' } });
  }),
);
