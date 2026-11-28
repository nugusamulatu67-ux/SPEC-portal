import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { agentForUser, createTestUser, referenceData } from './helpers';

describe('Profile academic year updates', () => {
  it('allows unrelated profile changes while retaining an unchanged inactive year', async () => {
    const { academicYear } = await referenceData();
    await prisma.academicYear.update({ where: { id: academicYear.id }, data: { active: false } });
    const user = await createTestUser({ verified: true });
    const agent = await agentForUser(user.id);

    const response = await agent
      .patch('/api/users/me/profile')
      .send({
        fullName: 'Updated Member',
        bio: 'Updated biography',
        academicYearId: academicYear.id,
      })
      .expect(200);

    expect(response.body.data.profile).toMatchObject({
      fullName: 'Updated Member',
      bio: 'Updated biography',
      academicYear: { id: academicYear.id },
    });
    const saved = await prisma.userProfile.findUniqueOrThrow({ where: { userId: user.id } });
    expect(saved.academicYearId).toBe(academicYear.id);
    expect(saved.bio).toBe('Updated biography');
  });

  it('rejects changing to an inactive academic year without saving other fields', async () => {
    const { academicYear } = await referenceData();
    const inactiveYear = await prisma.academicYear.create({
      data: { label: 'Inactive Year', sortOrder: 99, active: false },
    });
    const user = await createTestUser({ verified: true });
    const agent = await agentForUser(user.id);

    const response = await agent
      .patch('/api/users/me/profile')
      .send({ bio: 'Must not be saved', academicYearId: inactiveYear.id })
      .expect(400);

    expect(response.body.error.code).toBe('INVALID_ACADEMIC_YEAR');
    const saved = await prisma.userProfile.findUniqueOrThrow({ where: { userId: user.id } });
    expect(saved.academicYearId).toBe(academicYear.id);
    expect(saved.bio).toBeNull();
  });
});
