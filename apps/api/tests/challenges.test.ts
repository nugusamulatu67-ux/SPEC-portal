import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { agentForUser, createTestUser } from './helpers';

async function challenge(status: 'DRAFT' | 'OPEN' | 'CLOSED', slug: string) {
  return prisma.challenge.create({
    data: {
      slug,
      title: `${status} challenge`,
      description: 'A sufficiently detailed challenge description for testing.',
      difficulty: 'BEGINNER',
      category: 'Testing',
      languages: ['TypeScript'],
      points: 100,
      type: 'MANUAL',
      status,
      deadline: status === 'CLOSED' ? new Date(Date.now() - 60_000) : null,
    },
  });
}

describe('Challenge workflows', () => {
  it('filters published challenges without exposing drafts to members', async () => {
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    await challenge('DRAFT', 'draft-challenge');
    await challenge('OPEN', 'open-challenge');
    await challenge('CLOSED', 'closed-challenge');
    const agent = await agentForUser(member.id);

    const all = await agent.get('/api/challenges').expect(200);
    expect(all.body.data.map((item: { slug: string }) => item.slug).sort()).toEqual([
      'closed-challenge',
      'open-challenge',
    ]);

    const open = await agent.get('/api/challenges?status=OPEN').expect(200);
    expect(open.body.data.map((item: { slug: string }) => item.slug)).toEqual(['open-challenge']);

    const requestedDrafts = await agent.get('/api/challenges?status=DRAFT').expect(200);
    expect(
      requestedDrafts.body.data.every((item: { status: string }) => item.status !== 'DRAFT'),
    ).toBe(true);

    await agent.get('/api/challenges/draft-challenge').expect(404);
  });

  it('saves submissions and rejects submissions after the deadline', async () => {
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const open = await challenge('OPEN', 'submission-challenge');
    const closed = await challenge('CLOSED', 'closed-submission-challenge');
    const agent = await agentForUser(member.id);

    const response = await agent
      .post(`/api/challenges/${open.id}/submissions`)
      .send({ repoUrl: 'https://github.com/example/spec-submission' })
      .expect(201);
    expect(response.body.data.status).toBe('SUBMITTED');

    const detail = await agent.get(`/api/challenges/${open.slug}`).expect(200);
    expect(detail.body.data.mySubmission).toMatchObject({
      id: response.body.data.id,
      status: 'SUBMITTED',
      repoUrl: 'https://github.com/example/spec-submission',
    });

    const invalid = await agent
      .post(`/api/challenges/${open.id}/submissions`)
      .send({ answerText: 'short' })
      .expect(422);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const rejected = await agent
      .post(`/api/challenges/${closed.id}/submissions`)
      .send({ answerText: 'This answer is long enough to submit.' })
      .expect(409);
    expect(rejected.body.error.code).toBe('SUBMISSIONS_CLOSED');
  });
});
