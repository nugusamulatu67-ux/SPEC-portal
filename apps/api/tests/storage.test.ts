import { promises as fs } from 'node:fs';
import path from 'node:path';
import { urlSchema } from '@spec/shared';
import { describe, expect, it } from 'vitest';
import { config } from '../src/config';
import { saveImage, uploadsDirectory } from '../src/lib/storage';

describe('Development upload storage', () => {
  it('returns an absolute URL accepted by profile and content schemas', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
      'base64',
    );
    const result = await saveImage({ buffer: png, mimeType: 'image/png', purpose: 'avatar' });

    try {
      expect(result.url).toMatch(new RegExp(`^${config.appUrl}/uploads/avatar/`));
      expect(urlSchema.safeParse(result.url).success).toBe(true);
    } finally {
      const relativePath = new URL(result.url).pathname.replace(/^\/uploads\//, '');
      await fs.rm(path.join(uploadsDirectory, relativePath), { force: true });
    }
  });
});
