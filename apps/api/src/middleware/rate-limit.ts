import rateLimit from 'express-rate-limit';
import { config } from '../config';

const skip = () => config.isTest;

function limiter(windowMs: number, max: number, message: string) {
  return rateLimit({
    windowMs,
    max,
    skip,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message } },
  });
}

export const generalLimiter = limiter(15 * 60 * 1000, 600, 'Too many requests. Please slow down.');
export const authLimiter = limiter(
  15 * 60 * 1000,
  40,
  'Too many authentication attempts. Try again later.',
);
export const loginLimiter = limiter(
  15 * 60 * 1000,
  15,
  'Too many sign-in attempts. Try again later.',
);
export const contactLimiter = limiter(
  60 * 60 * 1000,
  5,
  'Too many messages sent. Try again later.',
);
export const writeLimiter = limiter(60 * 1000, 60, 'Too many requests. Please slow down.');
export const uploadLimiter = limiter(60 * 60 * 1000, 40, 'Too many uploads. Try again later.');
