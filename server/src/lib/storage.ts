import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

let s3Client: S3Client | null = null;

function assertSafeObjectKey(key: string): string {
  const trimmed = String(key || '').trim();
  if (
    !trimmed ||
    trimmed.startsWith('/') ||
    trimmed.includes('..') ||
    trimmed.includes('\\') ||
    trimmed.includes('\0')
  ) {
    throw new Error('Invalid object storage key.');
  }
  return trimmed;
}

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_REGION
  );
}

export function getStorageBucketName(): string {
  return (process.env.NEON_STORAGE_BUCKET || 'uploads').trim() || 'uploads';
}

export function getS3Client(): S3Client {
  if (!isStorageConfigured()) {
    const err = new Error('Object storage service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  if (!s3Client) {
    s3Client = new S3Client({
      region: process.env.AWS_REGION!.trim(),
      endpoint: process.env.AWS_ENDPOINT_URL_S3!.trim(),
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!.trim(),
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!.trim(),
      },
    });
  }
  return s3Client;
}

export async function uploadObject(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  const safeKey = assertSafeObjectKey(key);
  const s3 = getS3Client();
  await s3.send(
    new PutObjectCommand({
      Bucket: getStorageBucketName(),
      Key: safeKey,
      Body: body,
      ContentType: contentType,
      ContentDisposition: 'attachment',
      CacheControl: 'private, max-age=21600',
    })
  );
}

export async function getPresignedUrl(
  key: string,
  expiresIn = 3600,
  contentType?: string
): Promise<string> {
  const safeKey = assertSafeObjectKey(key);
  const boundedExpires = Math.max(60, Math.min(86400, Math.floor(expiresIn)));
  const s3 = getS3Client();
  return getSignedUrl(
    s3,
    new GetObjectCommand({
      Bucket: getStorageBucketName(),
      Key: safeKey,
      ResponseContentDisposition: 'attachment',
      ...(contentType ? { ResponseContentType: contentType } : {}),
    }),
    { expiresIn: boundedExpires }
  );
}

export async function deleteObject(key: string): Promise<void> {
  const safeKey = assertSafeObjectKey(key);
  const s3 = getS3Client();
  await s3.send(
    new DeleteObjectCommand({
      Bucket: getStorageBucketName(),
      Key: safeKey,
    })
  );
}
