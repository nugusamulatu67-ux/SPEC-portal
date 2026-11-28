import { describe, expect, it } from 'vitest';
import { redactRequestUrl } from '../src/middleware/security';

describe('Request log redaction', () => {
  it('removes token and account values from logged query strings', () => {
    const redacted = redactRequestUrl(
      '/api/auth/verify-email?token=secret-token&email=member%40example.com&next=%2Fapp',
    );

    expect(redacted).not.toContain('secret-token');
    expect(redacted).not.toContain('member%40example.com');
    expect(redacted).toContain('token=%5BREDACTED%5D');
    expect(redacted).toContain('email=%5BREDACTED%5D');
    expect(redacted).toContain('next=%2Fapp');
  });

  it('leaves URLs without sensitive query parameters unchanged', () => {
    expect(redactRequestUrl('/api/events?status=PUBLISHED&page=2')).toBe(
      '/api/events?status=PUBLISHED&page=2',
    );
    expect(redactRequestUrl('/api/health')).toBe('/api/health');
  });
});
