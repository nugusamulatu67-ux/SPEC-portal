import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { agentForUser, createTestUser } from './helpers';

describe('Authorization boundaries', () => {
  it('keeps membership review separate from authentication', async () => {
    const pending = await createTestUser({ verified: true, membershipStatus: 'PENDING' });
    const approved = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });

    const pendingAgent = await agentForUser(pending.id);
    await pendingAgent.get('/api/dashboard').expect(200);
    const pendingResponse = await pendingAgent.get('/api/challenges').expect(403);
    expect(pendingResponse.body.error.code).toBe('MEMBERSHIP_PENDING');

    const approvedAgent = await agentForUser(approved.id);
    await approvedAgent.get('/api/challenges').expect(200);
  });

  it('rejects member access to administrator endpoints', async () => {
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const admin = await createTestUser({
      role: 'ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });

    const memberAgent = await agentForUser(member.id);
    const memberResponse = await memberAgent.get('/api/admin/members').expect(403);
    expect(memberResponse.body.error.code).toBe('FORBIDDEN');

    const adminAgent = await agentForUser(admin.id);
    await adminAgent.get('/api/admin/members').expect(200);
  });

  it('prevents administrators from escalating their own permissions', async () => {
    const admin = await createTestUser({
      role: 'ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const otherAdmin = await createTestUser({
      role: 'ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });
    const agent = await agentForUser(admin.id);

    const escalation = await agent
      .patch(`/api/admin/members/${member.id}/role`)
      .send({ role: 'SUPER_ADMIN' })
      .expect(403);
    expect(escalation.body.error.code).toBe('ROLE_NOT_ASSIGNABLE');

    const suspension = await agent
      .patch(`/api/admin/members/${otherAdmin.id}/suspension`)
      .send({ suspended: true, reason: 'Not permitted' })
      .expect(403);
    expect(suspension.body.error.code).toBe('FORBIDDEN');
  });

  it('does not expose member-only dashboard announcements before approval', async () => {
    const author = await createTestUser({
      role: 'ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });
    await prisma.announcement.createMany({
      data: [
        {
          title: 'Public update',
          body: 'Visible to everyone.',
          visibility: 'PUBLIC',
          publishedAt: new Date(),
          authorId: author.id,
        },
        {
          title: 'Approved member update',
          body: 'Visible only after membership approval.',
          visibility: 'MEMBERS',
          publishedAt: new Date(),
          authorId: author.id,
        },
      ],
    });

    const pending = await createTestUser({ verified: true, membershipStatus: 'PENDING' });
    const approved = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const pendingDashboard = await (
      await agentForUser(pending.id)
    )
      .get('/api/dashboard')
      .expect(200);
    const approvedDashboard = await (
      await agentForUser(approved.id)
    )
      .get('/api/dashboard')
      .expect(200);

    expect(
      pendingDashboard.body.data.announcements.map((item: { title: string }) => item.title),
    ).toEqual(['Public update']);
    expect(
      approvedDashboard.body.data.announcements.map((item: { title: string }) => item.title),
    ).toContain('Approved member update');
  });

  it('omits audit activity from administrators without audit permission', async () => {
    const admin = await createTestUser({
      role: 'ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });
    const superAdmin = await createTestUser({
      role: 'SUPER_ADMIN',
      verified: true,
      membershipStatus: 'APPROVED',
    });
    await prisma.auditLog.create({
      data: { actorId: superAdmin.id, action: 'member.updated', targetType: 'User' },
    });

    const adminOverview = await (
      await agentForUser(admin.id)
    )
      .get('/api/admin/overview')
      .expect(200);
    const superAdminOverview = await (
      await agentForUser(superAdmin.id)
    )
      .get('/api/admin/overview')
      .expect(200);

    expect(adminOverview.body.data.recentActivity).toEqual([]);
    expect(superAdminOverview.body.data.recentActivity).toHaveLength(1);
  });
});
