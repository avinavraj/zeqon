import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';

const DEFAULT_BUCKET = process.env.NEON_STORAGE_BUCKET || 'uploads';

let filesClient: InstanceType<typeof Files> | null = null;

export function isStorageConfigured(): boolean {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_REGION
  );
}

export function getStorageBucketName(): string {
  return DEFAULT_BUCKET;
}

export function getFilesClient(): InstanceType<typeof Files> {
  if (!isStorageConfigured()) {
    const err = new Error('Object storage service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  if (!filesClient) {
    filesClient = new Files({
      adapter: neon({ bucket: DEFAULT_BUCKET }),
    });
  }
  return filesClient;
}
