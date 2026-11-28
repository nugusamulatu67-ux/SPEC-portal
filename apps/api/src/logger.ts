import pino from 'pino';
import { config } from './config';

export const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      'req.headers.cookie',
      'req.headers.authorization',
      'password',
      'confirmPassword',
      'token',
    ],
    censor: '[redacted]',
  },
  base: undefined,
});
