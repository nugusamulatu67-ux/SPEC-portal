import 'dotenv/config';
import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  APP_URL: z.string().url().default('http://localhost:5173'),
  DEV_WEB_ORIGIN: z.string().url().optional(),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  SESSION_TTL_DAYS: z.coerce.number().min(1).max(30).default(7),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  SMTP_HOST: z.string().trim().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanString,
  SMTP_USER: z.string().trim().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().trim().default('SPEC Club <no-reply@example.com>'),
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().trim().default('auto'),
  S3_BUCKET: z.string().trim().optional(),
  S3_ACCESS_KEY_ID: z.string().trim().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_PUBLIC_BASE_URL: z.string().url().optional(),
  LOG_LEVEL: z.string().default('info'),
  EXPOSE_DEV_AUTH_LINKS: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  // eslint-disable-next-line no-console
  console.error(
    `\nInvalid server configuration:\n${issues}\n\nCopy apps/api/.env.example to apps/api/.env and fill it in.\n`,
  );
  process.exit(1);
}

const env = parsed.data;
const isProduction = env.NODE_ENV === 'production';
const isTest = env.NODE_ENV === 'test';

if (isProduction && env.SESSION_SECRET.includes('replace-with')) {
  throw new Error(
    'SESSION_SECRET still has its placeholder value. Set a real secret before deploying.',
  );
}

function originOf(value: string): string {
  try {
    return new URL(value).origin;
  } catch {
    return value;
  }
}

const allowedOrigins = Array.from(
  new Set(
    [
      originOf(env.APP_URL),
      !isProduction && env.DEV_WEB_ORIGIN ? originOf(env.DEV_WEB_ORIGIN) : null,
    ].filter((v): v is string => Boolean(v)),
  ),
);

export const config = {
  env: env.NODE_ENV,
  isProduction,
  isTest,
  isDevelopment: env.NODE_ENV === 'development',
  port: env.PORT,
  appUrl: env.APP_URL.replace(/\/$/, ''),
  allowedOrigins,
  databaseUrl: env.DATABASE_URL,
  session: {
    secret: env.SESSION_SECRET,
    ttlDays: env.SESSION_TTL_DAYS,
    cookieName: 'spec_session',
    cookieSecure: isProduction,
  },
  bcryptRounds: env.BCRYPT_ROUNDS,
  email: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.EMAIL_FROM,
    configured: Boolean(env.SMTP_HOST),
  },
  storage: {
    provider: env.STORAGE_PROVIDER,
    s3: {
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION,
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      publicBaseUrl: env.S3_PUBLIC_BASE_URL,
      configured: Boolean(
        env.S3_BUCKET && env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY && env.S3_PUBLIC_BASE_URL,
      ),
    },
  },
  logLevel: isTest ? 'silent' : env.LOG_LEVEL,
  exposeDevAuthLinks: !isProduction && env.EXPOSE_DEV_AUTH_LINKS !== 'false',
  version: '1.0.0',
} as const;

if (isProduction) {
  if (new URL(env.APP_URL).protocol !== 'https:') {
    throw new Error('APP_URL must use HTTPS in production.');
  }
  if (config.storage.provider === 'local') {
    throw new Error(
      'STORAGE_PROVIDER=local is not allowed in production. Configure S3-compatible persistent storage.',
    );
  }
  if (config.storage.provider === 's3' && !config.storage.s3.configured) {
    throw new Error(
      'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, and S3_PUBLIC_BASE_URL.',
    );
  }
  if (!config.email.configured) {
    throw new Error(
      'SMTP_HOST is required in production so verification and password-reset emails can be delivered.',
    );
  }
}
