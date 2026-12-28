import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { query } from '../../lib/db';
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

    const prefix = `avatars/${uid}/`;
    const objectKey = `${prefix}${crypto.randomUUID()}.${ext}`;
    const safeName = sanitizeFilename(filename, ext);

    await uploadObject(objectKey, buffer, contentType);
    let url: string;
    const uploadId = `media-${crypto.randomUUID()}`;
    const staleKeys = new Set<string>();
    try {
      url = await getPresignedUrl(objectKey, 3600);
      const prevAvatarsRes = await query<{ object_key: string }>(
        `SELECT object_key FROM media_uploads WHERE user_id = $1 AND kind = 'avatar'`,
        [uid]
      );
      for (const r of prevAvatarsRes.rows) {
        if (r.object_key.startsWith(prefix)) staleKeys.add(r.object_key);
      }
      if (prevAvatarKey && prevAvatarKey.startsWith(prefix)) {
        staleKeys.add(prevAvatarKey);
      }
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
    } catch (dbErr) {
      // Compensate to avoid leaking orphaned objects if DB writes fail
      await deleteObject(objectKey).catch(() => {});
      throw dbErr;
    }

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
      filename: safeName,
      url,
    });
  } catch (err) {
    console.error('Avatar upload error:', err);
    res.status(500).json({ error: 'Failed to upload avatar.' });
  }
});

storageRouter.delete('/avatar', uploadLimiter, async (req: Request, res: Response) => {
  try {
    const uid = req.user!.id;
    const prefix = `avatars/${uid}/`;
    const prevRes = await query<{ avatar_key: string | null }>(
      'SELECT avatar_key FROM users WHERE id = $1',
      [uid]
    );
    const prevAvatarKey = prevRes.rows[0]?.avatar_key || null;

    const prevAvatarsRes = await query<{ object_key: string }>(
      `SELECT object_key FROM media_uploads WHERE user_id = $1 AND kind = 'avatar'`,
      [uid]
    );
    const keysToDelete = new Set<string>();
    for (const r of prevAvatarsRes.rows) {
      if (r.object_key.startsWith(prefix)) keysToDelete.add(r.object_key);
    }
    if (prevAvatarKey && prevAvatarKey.startsWith(prefix)) {
      keysToDelete.add(prevAvatarKey);
    }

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
