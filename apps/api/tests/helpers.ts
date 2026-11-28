import request from 'supertest';
import type { MembershipStatus, Role, UserStatus } from '@spec/shared';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { prisma } from '../src/db';
import { hashPassword, hashToken, randomToken } from '../src/lib/auth';

export const app = createApp();
export const api = request(app);
export const testPassword = 'MemberPass123';

export async function referenceData() {
  const department = await prisma.department.upsert({
    where: { code: 'CSE' },
    update: {},
    create: { name: 'Computer Science and Engineering', code: 'CSE' },
  });
  const academicYear = await prisma.academicYear.upsert({
    where: { label: 'Year 3' },
    update: {},
    create: { label: 'Year 3', sortOrder: 3 },
  });
  return { department, academicYear };
}

interface TestUserOptions {
  email?: string;
  fullName?: string;
  role?: Role;
  membershipStatus?: MembershipStatus;
  status?: UserStatus;
  verified?: boolean;
  withProfile?: boolean;
}

export async function createTestUser(options: TestUserOptions = {}) {
  const { department, academicYear } = await referenceData();
  const sequence = Math.random().toString(36).slice(2, 10);
  return prisma.user.create({
    data: {
      email: options.email ?? `member-${sequence}@example.com`,
      fullName: options.fullName ?? 'Test Member',
      passwordHash: await hashPassword(testPassword),
      role: options.role ?? 'MEMBER',
      membershipStatus: options.membershipStatus ?? 'PENDING',
      status: options.status ?? 'ACTIVE',
      emailVerifiedAt: options.verified ? new Date() : null,
      ...(options.withProfile === false
        ? {}
        : {
            profile: {
              create: {
                studentId: `STU-${sequence}`,
                departmentId: department.id,
                academicYearId: academicYear.id,
                programmingInterests: ['Web development'],
              },
            },
          }),
    },
  });
}

export async function createTestSession(userId: string): Promise<string> {
  const raw = randomToken();
  await prisma.session.create({
    data: {
      tokenHash: hashToken(raw),
      userId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  return raw;
}

export async function agentForUser(userId: string) {
  const agent = request.agent(app);
  const raw = await createTestSession(userId);
  agent.set('Cookie', `${config.session.cookieName}=${raw}`);
  return agent;
}
