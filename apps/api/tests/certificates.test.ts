import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { api, createTestUser } from './helpers';

describe('Certificate verification', () => {
  it('verifies valid certificates case-insensitively', async () => {
    const recipient = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const certificate = await prisma.certificate.create({
      data: {
        code: 'SPEC-TEST-1234',
        userId: recipient.id,
        recipientName: recipient.fullName,
        activity: 'Web Development Workshop',
        issuerName: 'SPEC',
        issuerRole: 'Club Administration',
      },
    });

    const response = await api
      .get(`/api/public/certificates/${certificate.code.toLowerCase()}`)
      .expect(200);
    expect(response.body.data).toMatchObject({
      valid: true,
      code: certificate.code,
      recipientName: recipient.fullName,
      activity: 'Web Development Workshop',
      revokedAt: null,
    });
  });

  it('keeps revoked records public while withholding the recipient name', async () => {
    const recipient = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const certificate = await prisma.certificate.create({
      data: {
        code: 'SPEC-TEST-5678',
        userId: recipient.id,
        recipientName: recipient.fullName,
        activity: 'Community Contribution',
        issuerName: 'SPEC',
        issuerRole: 'Club Administration',
        revokedAt: new Date(),
      },
    });

    const response = await api.get(`/api/public/certificates/${certificate.code}`).expect(200);
    expect(response.body.data.valid).toBe(false);
    expect(response.body.data.recipientName).toBeNull();
    expect(response.body.data.revokedAt).toEqual(expect.any(String));
  });

  it('does not reveal whether an unknown certificate exists', async () => {
    const response = await api.get('/api/public/certificates/SPEC-NOT-FOUND').expect(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
