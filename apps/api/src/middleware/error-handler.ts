import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../lib/errors';
import { validationDetails } from '../lib/http';
import { redactRequestUrl } from './security';
import { logger } from '../logger';

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (res.headersSent) return;

  if (error instanceof AppError) {
    res.status(error.status).json({
      error: {
        code: error.code,
        message: error.message,
        ...(error.details ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Please check the highlighted fields.',
        details: validationDetails(error),
      },
    });
    return;
  }

  if (error instanceof multer.MulterError) {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'File is too large (maximum 2 MB).'
        : 'Upload failed. Check the file and try again.';
    res.status(422).json({ error: { code: 'UPLOAD_ERROR', message } });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res
      .status(400)
      .json({ error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON.' } });
    return;
  }

  if (
    error instanceof Error &&
    'type' in error &&
    (error as { type?: string }).type === 'entity.too.large'
  ) {
    res
      .status(413)
      .json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' } });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res
        .status(409)
        .json({ error: { code: 'CONFLICT', message: 'That value is already in use.' } });
      return;
    }
    if (error.code === 'P2025') {
      res
        .status(404)
        .json({ error: { code: 'NOT_FOUND', message: 'The requested record was not found.' } });
      return;
    }
  }

  logger.error(
    { err: error, method: req.method, url: redactRequestUrl(req.originalUrl) },
    'Unhandled request error',
  );
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' },
  });
}
