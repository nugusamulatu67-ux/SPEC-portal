import { promises as fs } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { prisma } from '../src/db';
import { uploadsDirectory } from '../src/lib/storage';
import { agentForUser, api, createTestUser } from './helpers';

function eventPayload() {
  const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 2 * 60 * 60 * 1000);
  return {
    title: 'Organizer workshop',
    description: 'A practical workshop for club members.',
    type: 'WORKSHOP',
    startsAt: startsAt.toISOString(),
    endsAt: endsAt.toISOString(),
    timezone: 'Africa/Addis_Ababa',
    status: 'DRAFT',
  };
}

describe('Event organizer workflows', () => {
  it('lists and manages organizer-owned drafts without exposing other drafts', async () => {
    const owner = await createTestUser({ role: 'EVENT_ORGANIZER', verified: true });
    const other = await createTestUser({ role: 'EVENT_ORGANIZER', verified: true });
    const ownerAgent = await agentForUser(owner.id);
    const otherAgent = await agentForUser(other.id);

    const created = await ownerAgent.post('/api/events').send(eventPayload()).expect(201);
    expect(created.body.data.canManage).toBe(true);

    const managed = await ownerAgent.get('/api/events/managed').expect(200);
    expect(managed.body.data.map((event: { id: string }) => event.id)).toContain(
      created.body.data.id,
    );

    const otherManaged = await otherAgent.get('/api/events/managed').expect(200);
    expect(otherManaged.body.data).toEqual([]);

    const publicList = await api.get('/api/events').expect(200);
    expect(publicList.body.data.map((event: { id: string }) => event.id)).not.toContain(
      created.body.data.id,
    );

    await otherAgent
      .patch(`/api/events/${created.body.data.id}`)
      .send({ title: 'Unauthorized change' })
      .expect(403);
  });

  it('allows assigned organizers to manage an event and blocks unrelated members', async () => {
    const owner = await createTestUser({ role: 'EVENT_ORGANIZER', verified: true });
    const assigned = await createTestUser({ role: 'EVENT_ORGANIZER', verified: true });
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const ownerAgent = await agentForUser(owner.id);
    const created = await ownerAgent.post('/api/events').send(eventPayload()).expect(201);
    await prisma.eventOrganizer.create({
      data: { eventId: created.body.data.id, userId: assigned.id },
    });

    const assignedAgent = await agentForUser(assigned.id);
    const updated = await assignedAgent
      .patch(`/api/events/${created.body.data.id}`)
      .send({ venue: 'Jimma Institute of Technology' })
      .expect(200);
    expect(updated.body.data.venue).toBe('Jimma Institute of Technology');
    expect(updated.body.data.canManage).toBe(true);
    await assignedAgent.get(`/api/events/${created.body.data.id}/registrations`).expect(200);

    const memberAgent = await agentForUser(member.id);
    await memberAgent.get(`/api/events/${created.body.data.id}/registrations`).expect(403);
  });

  it('requires verified accounts and permits organizer event-cover uploads', async () => {
    const organizer = await createTestUser({ role: 'EVENT_ORGANIZER', verified: true });
    const unverified = await createTestUser({ role: 'EVENT_ORGANIZER', verified: false });
    const member = await createTestUser({ verified: true, membershipStatus: 'APPROVED' });
    const organizerAgent = await agentForUser(organizer.id);
    const unverifiedAgent = await agentForUser(unverified.id);
    const memberAgent = await agentForUser(member.id);

    const unverifiedResponse = await unverifiedAgent
      .post('/api/events')
      .send(eventPayload())
      .expect(403);
    expect(unverifiedResponse.body.error.code).toBe('EMAIL_UNVERIFIED');
    await memberAgent.post('/api/events').send(eventPayload()).expect(403);

    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
      'base64',
    );
    const invalidUpload = await organizerAgent
      .post('/api/uploads?purpose=event-cover')
      .attach('file', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
        filename: 'not-an-image.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect(invalidUpload.body.error.code).toBe('INVALID_FILE_TYPE');

    const uploaded = await organizerAgent
      .post('/api/uploads?purpose=event-cover')
      .attach('file', png, { filename: 'cover.png', contentType: 'image/png' })
      .expect(201);

    try {
      expect(uploaded.body.data.url).toContain('/uploads/event-cover/');
      await memberAgent
        .post('/api/uploads?purpose=event-cover')
        .attach('file', png, { filename: 'cover.png', contentType: 'image/png' })
        .expect(401);
    } finally {
      const relativePath = new URL(uploaded.body.data.url).pathname.replace(/^\/uploads\//, '');
      await fs.rm(path.join(uploadsDirectory, relativePath), { force: true });
    }
  });
});
