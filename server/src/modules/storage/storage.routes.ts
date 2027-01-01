import crypto from 'node:crypto';
import express, { Router, type Request, type Response } from 'express';
import { serverCache } from '../../lib/cache';
import { getPool } from '../../lib/db';
import { logEvent } from '../../lib/logger';
import {
  deleteObject,
  getPresignedUrl,
  getStorageBucketName,
  isStorageConfigured,
  uploadObject,
} from '../../lib/storage';
import {
  avatarUploadSchema,
  verifyBufferSignature,
} from './storage.schema';
import { createRateLimiter, requireAuth } from '../../middleware/security';

export const storageRouter = Router();

storageRouter.use(requireAuth);

const uploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  keyPrefix: 'storage-upload',
  keyBy: 'user',
});

const MIME_TO_EXT = new Map<string, string>([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

function sanitizeFilename(raw: string, ext: string): string {
  const withoutExt = raw.trim().replace(/\.[^.]+$/, '');
  const base = withoutExt
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${base || 'avatar'}.${ext}`;
}

function decodeBase64Payload(dataBase64: string, expectedContentType: string): Buffer | null {
  const trimmed = dataBase64.trim();
  const dataUrlMatch = /^data:([^;]+);base64,(.+)$/s.exec(trimmed);
  if (dataUrlMatch) {
    const declaredMime = dataUrlMatch[1].trim().toLowerCase();
    if (declaredMime !== expectedContentType.toLowerCase()) {
      return null;
    }
  }
  const raw = (dataUrlMatch ? dataUrlMatch[2] : trimmed).replace(/\s+/g, '');
  if (!raw || raw.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    return null;
  }
  return Buffer.from(raw, 'base64');
}

function logSettledDeletes(keys: string[], results: PromiseSettledResult<unknown>[], requestId?: string) {
  results.forEach((r, idx) => {
    if (r.status === 'rejected') {
      logEvent('warn', 's3_delete_failed', {
        requestId,
        objectKey: keys[idx],
        message: r.reason instanceof Error ? r.reason.message : String(r.reason),
      });
    }
  });
}

storageRouter.post(
  '/avatar',
  uploadLimiter,
  express.json({ limit: '4mb' }),
  async (req: Request, res: Response) => {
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
  const buffer = decodeBase64Payload(dataBase64, contentType);

  if (!buffer || buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Avatar image must be valid base64, match its MIME type, and be under 2 MB.' });
    return;
  }

  if (!verifyBufferSignature(buffer, contentType)) {
    res.status(400).json({
      error: 'Uploaded file contents do not match the declared image format.',
    });
    return;
  }

  const bucket = getStorageBucketName();
  const uid = req.user!.id;
  const prefix = `avatars/${uid}/`;
  const objectKey = `${prefix}${crypto.randomUUID()}.${ext}`;
  const safeName = sanitizeFilename(filename, ext);
  const uploadId = `media-${crypto.randomUUID()}`;

  let uploadedToStorage = false;
  try {
    await uploadObject(objectKey, buffer, contentType);
    uploadedToStorage = true;
    const url = await getPresignedUrl(objectKey, 21600);

    const staleKeys = new Set<string>();
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      // Serialize concurrent avatar upload/delete per user so the winning key is never deleted
      const userRes = await client.query<{ avatar_key: string | null }>(
        'SELECT avatar_key FROM users WHERE id = $1 FOR UPDATE',
        [uid]
      );
      const prevAvatarKey = userRes.rows[0]?.avatar_key || null;
      if (prevAvatarKey && prevAvatarKey.startsWith(prefix)) {
        staleKeys.add(prevAvatarKey);
      }

      const deletedRows = await client.query<{ object_key: string }>(
        `DELETE FROM media_uploads
         WHERE user_id = $1 AND kind = 'avatar' AND object_key <> $2
         RETURNING object_key`,
        [uid, objectKey]
      );
      for (const r of deletedRows.rows) {
        if (r.object_key.startsWith(prefix)) staleKeys.add(r.object_key);
      }
      staleKeys.delete(objectKey);

      await client.query(
        `INSERT INTO media_uploads (id, user_id, bucket, object_key, filename, content_type, byte_size, kind)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'avatar')`,
        [uploadId, uid, bucket, objectKey, safeName, contentType, buffer.length]
      );
      await client.query('UPDATE users SET avatar_key = $1 WHERE id = $2', [
        objectKey,
        uid,
      ]);
      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw dbErr;
    } finally {
      client.release();
    }

    if (staleKeys.size > 0) {
      const keyList = Array.from(staleKeys);
      const settled = await Promise.allSettled(keyList.map((k) => deleteObject(k)));
      logSettledDeletes(keyList, settled, req.requestId);
    }

    serverCache.invalidatePrefix('leaderboard:');
    res.status(201).json({
      id: uploadId,
      filename: safeName,
      url,
    });
  } catch (err) {
    if (uploadedToStorage) {
      await deleteObject(objectKey).catch((delErr) => {
        logEvent('warn', 's3_compensate_delete_failed', {
          requestId: req.requestId,
          objectKey,
          message: delErr instanceof Error ? delErr.message : String(delErr),
        });
      });
    }
    logEvent('error', 'avatar_upload_failed', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to upload avatar.' });
  }
});

storageRouter.delete('/avatar', uploadLimiter, async (req: Request, res: Response) => {
  if (!isStorageConfigured()) {
    res.status(503).json({ error: 'Object storage is not configured.' });
    return;
  }

  const uid = req.user!.id;
  const prefix = `avatars/${uid}/`;
  const keysToDelete = new Set<string>();

  try {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      const prevRes = await client.query<{ avatar_key: string | null }>(
        'SELECT avatar_key FROM users WHERE id = $1 FOR UPDATE',
        [uid]
      );
      const prevAvatarKey = prevRes.rows[0]?.avatar_key || null;
      if (prevAvatarKey && prevAvatarKey.startsWith(prefix)) {
        keysToDelete.add(prevAvatarKey);
      }

      const deletedRows = await client.query<{ object_key: string }>(
        `DELETE FROM media_uploads WHERE user_id = $1 AND kind = 'avatar' RETURNING object_key`,
        [uid]
      );
      for (const r of deletedRows.rows) {
        if (r.object_key.startsWith(prefix)) keysToDelete.add(r.object_key);
      }

      await client.query('UPDATE users SET avatar_key = NULL WHERE id = $1', [uid]);
      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK').catch(() => {});
      throw dbErr;
    } finally {
      client.release();
    }

    if (keysToDelete.size > 0) {
      const keyList = Array.from(keysToDelete);
      const settled = await Promise.allSettled(keyList.map((k) => deleteObject(k)));
      logSettledDeletes(keyList, settled, req.requestId);
    }

    serverCache.invalidatePrefix('leaderboard:');
    res.json({ ok: true });
  } catch (err) {
    logEvent('error', 'avatar_remove_failed', {
      requestId: req.requestId,
      message: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json({ error: 'Failed to remove avatar.' });
  }
});
