import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { verifyPassword } from '../src/lib/auth';
import { api, app, createTestUser, referenceData, testPassword } from './helpers';

describe('Authentication workflows', () => {
  it('registers a member, verifies email, and creates a usable session', async () => {
    const { department, academicYear } = await referenceData();
    const registration = await api
      .post('/api/auth/register')
      .send({
        fullName: 'New Member',
        email: 'new.member@example.com',
        studentId: 'STU/1001/22',
        departmentId: department.id,
        academicYearId: academicYear.id,
        programmingInterests: ['TypeScript'],
        experienceLevel: 'BEGINNER',
        password: testPassword,
        confirmPassword: testPassword,
        role: 'SUPER_ADMIN',
      })
      .expect(201);

    expect(registration.body.data.message).toContain('Account created');
    const verificationUrl = registration.body.data.devVerificationUrl as string;
    const token = new URL(verificationUrl).searchParams.get('token');
    expect(token).toBeTruthy();

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: 'new.member@example.com' },
    });
    expect(user.role).toBe('MEMBER');
    expect(user.membershipStatus).toBe('PENDING');
    expect(user.emailVerifiedAt).toBeNull();
    expect(await verifyPassword(testPassword, user.passwordHash)).toBe(true);

    const unverifiedLogin = await api
      .post('/api/auth/login')
      .send({ email: user.email, password: testPassword })
      .expect(403);
    expect(unverifiedLogin.body.error.code).toBe('EMAIL_UNVERIFIED');

    const agent = request.agent(app);
    await agent.post('/api/auth/verify-email').send({ token }).expect(200);

    const session = await agent.get('/api/auth/me').expect(200);
    expect(session.body.data.user).toMatchObject({
      id: user.id,
      email: user.email,
      role: 'MEMBER',
      membershipStatus: 'PENDING',
      emailVerified: true,
    });

    const reusedVerification = await agent
      .post('/api/auth/verify-email')
      .send({ token })
      .expect(400);
    expect(reusedVerification.body.error.code).toBe('TOKEN_USED');
  });

  it('uses a generic response for existing and unknown forgot-password emails', async () => {
    const existingUser = await createTestUser({ email: 'existing@example.com', verified: true });
    const existing = await api
      .post('/api/auth/forgot-password')
      .send({ email: existingUser.email })
      .expect(200);
    const unknown = await api
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@example.com' })
      .expect(200);

    expect(existing.body.data.message).toBe(unknown.body.data.message);
    expect(existing.body.data.devResetUrl).toEqual(expect.any(String));
    expect(unknown.body.data.devResetUrl).toBeUndefined();
  });
});
