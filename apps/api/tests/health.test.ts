import { describe, expect, it, vi } from 'vitest';
import { config } from '../src/config';
import { prisma } from '../src/db';
import { api } from './helpers';

describe('API foundation', () => {
  it('reports health and database readiness', async () => {
    const health = await api.get('/api/health').expect(200);
    expect(health.body).toMatchObject({ status: 'ok', environment: 'test' });

    const ready = await api.get('/api/health/ready').expect(200);
    expect(ready.body).toEqual({ status: 'ready' });
  });

  it('keeps liveness independent of session and database loading', async () => {
    const sessionLookup = vi.spyOn(prisma.session, 'findUnique');
    try {
      await api
        .get('/api/health')
        .set('Cookie', `${config.session.cookieName}=invalid-session`)
        .expect(200);
      expect(sessionLookup).not.toHaveBeenCalled();
    } finally {
      sessionLookup.mockRestore();
    }
  });

  it('returns the standard error envelope for unknown API routes', async () => {
    const response = await api.get('/api/does-not-exist').expect(404);
    expect(response.body).toEqual({
      error: { code: 'NOT_FOUND', message: 'API route not found.' },
    });
  });

  it('blocks cross-site state-changing requests', async () => {
    const response = await api
      .post('/api/auth/login')
      .set('Origin', 'https://untrusted.example')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ email: 'member@example.com', password: 'MemberPass123' })
      .expect(403);

    expect(response.body.error.code).toBe('CSRF_BLOCKED');
  });
});
