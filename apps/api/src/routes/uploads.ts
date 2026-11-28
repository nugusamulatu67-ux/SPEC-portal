import { Router } from 'express';
import multer from 'multer';
import { uploadQuerySchema } from '@spec/shared';
import { hasPermission } from '@spec/shared';
import { asyncHandler, parseInput } from '../lib/http';
import { badRequest, unauthorized } from '../lib/errors';
import { requireAuth } from '../middleware/session';
import { uploadLimiter } from '../middleware/rate-limit';
import { ALLOWED_IMAGE_TYPES, MAX_UPLOAD_BYTES, saveImage } from '../lib/storage';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
      callback(badRequest('Upload a JPEG, PNG or WebP image.', 'INVALID_FILE_TYPE'));
      return;
    }
    callback(null, true);
  },
});

export const uploadsRouter = Router();

uploadsRouter.post(
  '/',
  requireAuth,
  uploadLimiter,
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    if (!auth.emailVerified)
      throw unauthorized('Verify your email address first.', 'EMAIL_UNVERIFIED');
    const { purpose } = parseInput(uploadQuerySchema, req.query);
    const file = req.file;
    if (!file) throw badRequest('Choose an image to upload.', 'FILE_REQUIRED');

    const isStaff = auth.role === 'ADMIN' || auth.role === 'SUPER_ADMIN';
    if (purpose === 'event-cover') {
      if (!hasPermission(auth.role, 'events:create')) {
        throw unauthorized('You do not have permission to upload event covers.', 'FORBIDDEN');
      }
    } else if ((purpose === 'leader-photo' || purpose === 'resource') && !isStaff) {
      throw unauthorized('You do not have permission to upload this type of image.', 'FORBIDDEN');
    }

    const result = await saveImage({ buffer: file.buffer, mimeType: file.mimetype, purpose });
    res.status(201).json({ data: result });
  }),
);
