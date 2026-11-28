import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const testDatabaseUrl =
  process.env.TEST_DATABASE_URL ?? 'postgresql://spec:spec_dev_password@127.0.0.1:5433/spec_test';

export default defineConfig({
  resolve: {
    alias: {
      '@spec/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    globals: false,
    fileParallelism: false,
    globalSetup: ['./tests/global-setup.ts'],
    setupFiles: ['./tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
      SESSION_SECRET: 'test-session-secret-value-that-is-long-enough-123456',
      APP_URL: 'http://localhost:5173',
      LOG_LEVEL: 'silent',
      BCRYPT_ROUNDS: '4',
    },
    include: ['tests/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/index.ts'],
    },
  },
});
