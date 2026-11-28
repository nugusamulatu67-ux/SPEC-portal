import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveWebDist } from '../src/app';

describe('SPA asset discovery', () => {
  it('resolves a relative WEB_DIST_DIR to an absolute path', async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spec-spa-'));
    const previous = process.env.WEB_DIST_DIR;
    await fs.writeFile(path.join(directory, 'index.html'), '<div id="root"></div>');
    process.env.WEB_DIST_DIR = path.relative(process.cwd(), directory);

    try {
      expect(resolveWebDist()).toBe(path.resolve(directory));
    } finally {
      if (previous === undefined) delete process.env.WEB_DIST_DIR;
      else process.env.WEB_DIST_DIR = previous;
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
