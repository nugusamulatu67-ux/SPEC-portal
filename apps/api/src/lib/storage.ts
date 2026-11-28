import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { config } from '../config';
import { logger } from '../logger';
import { badRequest, serviceUnavailable } from './errors';

const IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const ALLOWED_IMAGE_TYPES = Object.keys(IMAGE_TYPES);
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function matchesImageSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

export type UploadPurpose =
  'avatar' | 'project-cover' | 'event-cover' | 'leader-photo' | 'resource';

export const uploadsDirectory = path.resolve(process.cwd(), 'uploads');

let s3Client: S3Client | null = null;

function getS3(): S3Client {
  if (!config.storage.s3.configured) {
    throw serviceUnavailable(
      'Object storage is not configured. Administrators must set the S3 storage environment variables.',
      'STORAGE_UNAVAILABLE',
    );
  }
  if (!s3Client) {
    s3Client = new S3Client({
      region: config.storage.s3.region,
      endpoint: config.storage.s3.endpoint,
      forcePathStyle: Boolean(config.storage.s3.endpoint),
      credentials: {
        accessKeyId: config.storage.s3.accessKeyId!,
        secretAccessKey: config.storage.s3.secretAccessKey!,
      },
    });
  }
  return s3Client;
}

export function extensionForMime(mime: string): string | null {
  return IMAGE_TYPES[mime] ?? null;
}

export async function saveImage(input: {
  buffer: Buffer;
  mimeType: string;
  purpose: UploadPurpose;
}): Promise<{ url: string }> {
  const extension = extensionForMime(input.mimeType);
  if (!extension || !matchesImageSignature(input.buffer, input.mimeType))
    throw badRequest(
      'Unsupported image type. Upload a JPEG, PNG or WebP image.',
      'INVALID_FILE_TYPE',
    );

  const key = `spec/${input.purpose}/${randomUUID()}.${extension}`;

  if (config.storage.provider === 's3') {
    const client = getS3();
    await client.send(
      new PutObjectCommand({
        Bucket: config.storage.s3.bucket!,
        Key: key,
        Body: input.buffer,
        ContentType: input.mimeType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    );
    const base = config.storage.s3.publicBaseUrl!.replace(/\/$/, '');
    return { url: `${base}/${key}` };
  }

  if (config.isProduction) {
    throw serviceUnavailable(
      'Persistent object storage is not configured. Set STORAGE_PROVIDER=s3 and the S3 variables in production.',
      'STORAGE_UNAVAILABLE',
    );
  }

  const targetDir = path.join(uploadsDirectory, input.purpose);
  await fs.mkdir(targetDir, { recursive: true });
  const fileName = path.basename(key);
  await fs.writeFile(path.join(targetDir, fileName), input.buffer);
  logger.debug({ key }, 'Saved development upload');
  return { url: `${config.appUrl}/uploads/${input.purpose}/${fileName}` };
}
