import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { query } from '../lib/db';
import {
  deleteObject,
  getPresignedUrl,
  getStorageBucketName,
  isStorageConfigured,
  uploadObject,
} from '../lib/storage';
import {
  avatarUploadSchema,
  fileUploadSchema,
  verifyBufferSignature,
} from '../lib/validation';
import { createRateLimiter, requireAuth } from '../middleware/security';

export const storageRouter = Router();

storageRouter.use(requireAuth);

const uploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'storage-upload',
});

const MIME_TO_EXT = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
  ['text/plain', 'txt'],
  ['application/json', 'json'],
  ['application/pdf', 'pdf'],
]);

function sanitizeFilename(raw: string, fallbackExt: string): string {
  const clean = raw
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^\.+/, '')
    .slice(0, 80);
  return clean || `file.${fallbackExt}`;
}

function decodeBase64Payload(dataBase64: string): Buffer | null {
  const clean = dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
  if (!clean) return null;
  return Buffer.from(clean, 'base64');
}

storageRouter.post('/avatar', uploadLimiter, async (req: Request, res: Response) => {
  if (!isStorageConfigured()) {
    res.status(503).json({ error: 'Object storage is not configured.' });
    return;
  }

  const parsed = avatarUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid avatar upload payload.',
    });
    return;
  }

  const { filename, contentType, dataBase64 } = parsed.data;
  const ext = MIME_TO_EXT.get(contentType) || 'png';
  const buffer = decodeBase64Payload(dataBase64);

  if (!buffer || buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Avatar image must be non-empty and under 2 MB.' });
    return;
  }

  if (!verifyBufferSignature(buffer, contentType)) {
    res.status(400).json({
      error: 'Uploaded file contents do not match the declared image format.',
    });
    return;
  }

  try {
    const bucket = getStorageBucketName();
    const uid = req.user!.id;
    const prevRes = await query<{ avatar_key: string | null }>(
      'SELECT avatar_key FROM users WHERE id = $1',
      [uid]
    );
    const prevAvatarKey = prevRes.rows[0]?.avatar_key || null;

    const objectKey = `avatars/${uid}/${crypto.randomUUID()}.${ext}`;
    const safeName = sanitizeFilename(filename, ext);

    await uploadObject(objectKey, buffer, contentType);
    const url = await getPresignedUrl(objectKey, 3600);
    const uploadId = `media-${crypto.randomUUID()}`;

    const prevAvatarsRes = await query<{ object_key: string }>(
      `SELECT object_key FROM media_uploads WHERE user_id = $1 AND kind = 'avatar'`,
      [uid]
    );
    const staleKeys = new Set<string>(prevAvatarsRes.rows.map((r) => r.object_key));
    if (prevAvatarKey) staleKeys.add(prevAvatarKey);
    staleKeys.delete(objectKey);

    await query(
      `INSERT INTO media_uploads (id, user_id, bucket, object_key, filename, content_type, byte_size, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'avatar')`,
      [uploadId, uid, bucket, objectKey, safeName, contentType, buffer.length]
    );
    await query('UPDATE users SET avatar_key = $1 WHERE id = $2', [
      objectKey,
      uid,
    ]);

    if (staleKeys.size > 0) {
      await Promise.allSettled([
        ...Array.from(staleKeys).map((k) => deleteObject(k)),
        query(
          `DELETE FROM media_uploads WHERE user_id = $1 AND kind = 'avatar' AND object_key <> $2`,
          [uid, objectKey]
        ),
      ]);
    }

    res.status(201).json({
      id: uploadId,
      bucket,
      objectKey,
      filename: safeName,
      url,
    });
  } catch (err) {
    console.error('Avatar upload error:', err);
    res.status(500).json({ error: 'Failed to upload avatar.' });
  }
});

storageRouter.delete('/avatar', async (req: Request, res: Response) => {
  try {
    const uid = req.user!.id;
    const prevRes = await query<{ avatar_key: string | null }>(
      'SELECT avatar_key FROM users WHERE id = $1',
      [uid]
    );
    const prevAvatarKey = prevRes.rows[0]?.avatar_key || null;

    const prevAvatarsRes = await query<{ object_key: string }>(
      `SELECT object_key FROM media_uploads WHERE user_id = $1 AND kind = 'avatar'`,
      [uid]
    );
    const keysToDelete = new Set<string>(prevAvatarsRes.rows.map((r) => r.object_key));
    if (prevAvatarKey) keysToDelete.add(prevAvatarKey);

    await query('UPDATE users SET avatar_key = NULL WHERE id = $1', [uid]);

    await query(
      `DELETE FROM media_uploads WHERE user_id = $1 AND kind = 'avatar'`,
      [uid]
    );
    if (keysToDelete.size > 0 && isStorageConfigured()) {
      await Promise.allSettled(Array.from(keysToDelete).map((k) => deleteObject(k)));
    }

    res.json({ ok: true });
  } catch (err) {
    console.error('Remove avatar error:', err);
    res.status(500).json({ error: 'Failed to remove avatar.' });
  }
});

storageRouter.post('/upload', uploadLimiter, async (req: Request, res: Response) => {
  if (!isStorageConfigured()) {
    res.status(503).json({ error: 'Object storage is not configured.' });
    return;
  }

  const parsed = fileUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid file upload payload.',
    });
    return;
  }

  const { filename, contentType, dataBase64, kind } = parsed.data;
  const ext = MIME_TO_EXT.get(contentType) || 'bin';
  const buffer = decodeBase64Payload(dataBase64);

  if (!buffer || buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    res.status(400).json({ error: 'Uploaded file must be non-empty and under 4 MB.' });
    return;
  }

  if (!verifyBufferSignature(buffer, contentType)) {
    res.status(400).json({
      error: 'File content failed security signature verification.',
    });
    return;
  }

  try {
    const bucket = getStorageBucketName();
    const uid = req.user!.id;
    const safeName = sanitizeFilename(filename, ext);
    const objectKey = `users/${uid}/${crypto.randomUUID()}-${safeName}`;

    await uploadObject(objectKey, buffer, contentType);
    const url = await getPresignedUrl(objectKey, 3600);
    const uploadId = `media-${crypto.randomUUID()}`;

    await query(
      `INSERT INTO media_uploads (id, user_id, bucket, object_key, filename, content_type, byte_size, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [uploadId, uid, bucket, objectKey, safeName, contentType, buffer.length, kind]
    );

    res.status(201).json({
      item: {
        id: uploadId,
        bucket,
        objectKey,
        filename: safeName,
        contentType,
        byteSize: buffer.length,
        kind,
        url,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Storage upload error:', err);
    res.status(500).json({ error: 'Failed to upload file.' });
  }
});

storageRouter.get('/files', async (req: Request, res: Response) => {
  if (!isStorageConfigured()) {
    res.status(503).json({ error: 'Object storage is not configured.' });
    return;
  }

  try {
    const rows = await query<{
      id: string;
      bucket: string;
      object_key: string;
      filename: string;
      content_type: string;
      byte_size: number;
      kind: string;
      created_at: string;
    }>(
      `SELECT id, bucket, object_key, filename, content_type, byte_size, kind, created_at
       FROM media_uploads
       WHERE user_id = $1 AND kind <> 'avatar'
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.user!.id]
    );

    const items = await Promise.all(
      rows.rows.map(async (r) => ({
        id: r.id,
        bucket: r.bucket,
        objectKey: r.object_key,
        filename: r.filename,
        contentType: r.content_type,
        byteSize: r.byte_size,
        kind: r.kind,
        createdAt: r.created_at,
        url: await getPresignedUrl(r.object_key, 3600),
      }))
    );

    res.json({
      bucket: getStorageBucketName(),
      items,
    });
  } catch (err) {
    console.error('List files error:', err);
    res.status(500).json({ error: 'Failed to list uploaded files.' });
  }
});

storageRouter.delete('/files/:id', async (req: Request, res: Response) => {
  if (!isStorageConfigured()) {
    res.status(503).json({ error: 'Object storage is not configured.' });
    return;
  }

  const fileId = String(req.params.id || '');
  if (!/^media-[a-f0-9-]{36}$/i.test(fileId)) {
    res.status(400).json({ error: 'Invalid file ID.' });
    return;
  }

  try {
    const uid = req.user!.id;
    const existing = await query<{ id: string; object_key: string }>(
      'SELECT id, object_key FROM media_uploads WHERE id = $1 AND user_id = $2',
      [fileId, uid]
    );
    const row = existing.rows[0];
    if (!row) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }

    await deleteObject(row.object_key);
    await query('DELETE FROM media_uploads WHERE id = $1 AND user_id = $2', [
      row.id,
      uid,
    ]);
    await query(
      'UPDATE users SET avatar_key = NULL WHERE id = $1 AND avatar_key = $2',
      [uid, row.object_key]
    );

    res.json({ ok: true, id: row.id });
  } catch (err) {
    console.error('Delete file error:', err);
    res.status(500).json({ error: 'Failed to delete file.' });
  }
});
