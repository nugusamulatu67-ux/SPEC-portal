import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { config } from '../config';
import { logger } from '../logger';
import { AppError } from '../lib/errors';

export const securityHeaders = helmet({
  contentSecurityPolicy: config.isProduction
    ? {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null,
        },
      }
    : false,
  crossOriginResourcePolicy: { policy: 'same-site' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
});

export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && !['same-origin', 'same-site', 'none'].includes(fetchSite)) {
    return next(new AppError(403, 'CSRF_BLOCKED', 'Cross-site request blocked.'));
  }

  const origin = req.get('origin');
  if (origin) {
    let originValue: string;
    try {
      originValue = new URL(origin).origin;
    } catch {
      return next(new AppError(403, 'CSRF_BLOCKED', 'Invalid request origin.'));
    }
    if (!config.allowedOrigins.includes(originValue)) {
      return next(new AppError(403, 'CSRF_BLOCKED', 'Request origin is not allowed.'));
    }
  }

  next();
}

const SENSITIVE_QUERY_KEYS = new Set([
  'token',
  'access_token',
  'refresh_token',
  'code',
  'password',
  'secret',
  'api_key',
  'apikey',
  'session',
  'email',
]);

export function redactRequestUrl(value: string): string {
  const separator = value.indexOf('?');
  if (separator === -1) return value;

  const pathname = value.slice(0, separator);
  const params = new URLSearchParams(value.slice(separator + 1));
  let changed = false;
  for (const key of params.keys()) {
    if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
      params.set(key, '[REDACTED]');
      changed = true;
    }
  }
  return changed ? `${pathname}?${params.toString()}` : value;
}

export const requestLogger = pinoHttp({
  logger,
  autoLogging: {
    ignore: (req) => req.url === '/api/health' || req.url === '/api/health/ready',
  },
  customLogLevel: (_req, res, err) => {
    if (err || res.statusCode >= 500) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },
  serializers: {
    req(req) {
      return { method: req.method, url: redactRequestUrl(req.url) };
    },
    res(res) {
      return { statusCode: res.statusCode };
    },
  },
});
