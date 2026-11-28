import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, fieldErrors } from '@/lib/api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('apiRequest', () => {
  it('preserves nested backend errors and field details', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Please check the highlighted fields.',
              details: [{ path: 'email', message: 'Enter a valid email address' }],
            },
          },
          422,
        ),
      ),
    );

    const error = await apiRequest('/api/auth/register', { method: 'POST' }).catch(
      (value: unknown) => value,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Please check the highlighted fields.',
    });
    expect(fieldErrors(error)).toEqual({ email: 'Enter a valid email address' });
  });

  it('reports network failures as a stable client error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(apiRequest('/api/public/stats')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('notifies the application when a response is unauthorized', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Sign in to continue.' } }, 401),
        ),
    );
    const listener = vi.fn();
    window.addEventListener('spec:unauthorized', listener);

    await expect(apiRequest('/api/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener('spec:unauthorized', listener);
  });
});
