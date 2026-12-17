import { Files } from 'files-sdk';
import { neon } from 'files-sdk/neon';

const DEFAULT_BUCKET = process.env.NEON_STORAGE_BUCKET || 'uploads';

let filesClient = null;

export function isStorageConfigured() {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ENDPOINT_URL_S3 &&
      process.env.AWS_REGION
  );
}

export function getStorageBucketName() {
  return DEFAULT_BUCKET;
}

export function getFilesClient() {
  if (!isStorageConfigured()) {
    const err = new Error(
      'Neon Object Storage AWS_* variables are not configured in .env.local'
    );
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
