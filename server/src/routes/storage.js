import crypto from 'node:crypto';
import { Router } from 'express';
import { query } from '../lib/db.js';
import {
  getFilesClient,
  getStorageBucketName,
  isStorageConfigured,
} from '../lib/storage.js';
import { requireAuth } from '../middleware/requireAuth.js';

export const storageRouter = Router();

storageRouter.use(requireAuth);

const ALLOWED_IMAGE_MIMES = new Map([
  ['image/png', 'png'],
  ['image/jpeg', 'jpg'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
]);

const ALLOWED_GENERAL_MIMES = new Map([
  ...ALLOWED_IMAGE_MIMES,
  ['text/plain', 'txt'],
  ['application/json', 'json'],
  ['application/pdf', 'pdf'],
]);

function sanitizeFilename(raw, fallbackExt = 'bin') {
  const clean = String(raw || `file.${fallbackExt}`)
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
  return clean || `file.${fallbackExt}`;
}

function decodeBase64Payload(dataBase64) {
  const clean = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  if (!clean) return null;
  return Buffer.from(clean, 'base64');
}

storageRouter.post('/avatar', async (req, res) => {
  if (!isStorageConfigured()) {
    return res
      .status(503)
      .json({ error: 'Neon Object Storage is not configured.' });
  }

  const { filename, contentType, dataBase64 } = req.body || {};
  const ext = ALLOWED_IMAGE_MIMES.get(String(contentType || '').toLowerCase());
  if (!ext) {
    return res.status(400).json({
      error: 'Unsupported avatar format. Use PNG, JPEG, WebP, or GIF.',
    });
  }

  const buffer = decodeBase64Payload(dataBase64);
  if (!buffer || buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    return res.status(400).json({
      error: 'Avatar image must be non-empty and under 2 MB.',
    });
  }

  try {
    const files = getFilesClient();
    const bucket = getStorageBucketName();
    const objectKey = `avatars/${req.user.id}/${crypto.randomUUID()}.${ext}`;
    const safeName = sanitizeFilename(filename, ext);

    await files.upload(objectKey, buffer, { contentType });
    const url = await files.url(objectKey, { expiresIn: 3600 });
    const uploadId = `media-${crypto.randomUUID()}`;

    await query(
      `INSERT INTO media_uploads (id, user_id, bucket, object_key, filename, content_type, byte_size, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'avatar')`,
      [uploadId, req.user.id, bucket, objectKey, safeName, contentType, buffer.length]
    );
    await query('UPDATE users SET avatar_key = $1 WHERE id = $2', [
      objectKey,
      req.user.id,
    ]);

    return res.status(201).json({
      id: uploadId,
      bucket,
      objectKey,
      filename: safeName,
      url,
    });
  } catch (err) {
    console.error('Avatar upload error:', err);
    return res.status(500).json({ error: 'Failed to upload avatar.' });
  }
});

storageRouter.post('/upload', async (req, res) => {
  if (!isStorageConfigured()) {
    return res
      .status(503)
      .json({ error: 'Neon Object Storage is not configured.' });
  }

  const { filename, contentType, dataBase64, kind } = req.body || {};
  const cleanMime = String(contentType || 'application/octet-stream').toLowerCase();
  const ext = ALLOWED_GENERAL_MIMES.get(cleanMime) || 'bin';

  const buffer = decodeBase64Payload(dataBase64);
  if (!buffer || buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
    return res.status(400).json({
      error: 'Uploaded file must be non-empty and under 4 MB.',
    });
  }

  try {
    const files = getFilesClient();
    const bucket = getStorageBucketName();
    const safeName = sanitizeFilename(filename, ext);
    const objectKey = `users/${req.user.id}/${crypto.randomUUID()}-${safeName}`;
    const cleanKind = String(kind || 'attachment').slice(0, 32);

    await files.upload(objectKey, buffer, { contentType: cleanMime });
    const url = await files.url(objectKey, { expiresIn: 3600 });
    const uploadId = `media-${crypto.randomUUID()}`;

    await query(
      `INSERT INTO media_uploads (id, user_id, bucket, object_key, filename, content_type, byte_size, kind)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        uploadId,
        req.user.id,
        bucket,
        objectKey,
        safeName,
        cleanMime,
        buffer.length,
        cleanKind,
      ]
    );

    return res.status(201).json({
      item: {
        id: uploadId,
        bucket,
        objectKey,
        filename: safeName,
        contentType: cleanMime,
        byteSize: buffer.length,
        kind: cleanKind,
        url,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    console.error('Storage upload error:', err);
    return res.status(500).json({ error: 'Failed to upload file.' });
  }
});

storageRouter.get('/files', async (req, res) => {
  if (!isStorageConfigured()) {
    return res
      .status(503)
      .json({ error: 'Neon Object Storage is not configured.' });
  }

  try {
    const files = getFilesClient();
    const rows = await query(
      `SELECT id, bucket, object_key, filename, content_type, byte_size, kind, created_at
       FROM media_uploads
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.user.id]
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
        url: await files.url(r.object_key, { expiresIn: 3600 }),
      }))
    );

    return res.json({
      bucket: getStorageBucketName(),
      items,
    });
  } catch (err) {
    console.error('List files error:', err);
    return res.status(500).json({ error: 'Failed to list uploaded files.' });
  }
});

storageRouter.delete('/files/:id', async (req, res) => {
  if (!isStorageConfigured()) {
    return res
      .status(503)
      .json({ error: 'Neon Object Storage is not configured.' });
  }

  try {
    const existing = await query(
      'SELECT id, object_key FROM media_uploads WHERE id = $1 AND user_id = $2',
      [req.params.id, req.user.id]
    );
    const row = existing.rows[0];
    if (!row) {
      return res.status(404).json({ error: 'File not found.' });
    }

    const files = getFilesClient();
    await files.delete(row.object_key);
    await query('DELETE FROM media_uploads WHERE id = $1 AND user_id = $2', [
      row.id,
      req.user.id,
    ]);
    await query(
      'UPDATE users SET avatar_key = NULL WHERE id = $1 AND avatar_key = $2',
      [req.user.id, row.object_key]
    );

    return res.json({ ok: true, id: row.id });
  } catch (err) {
    console.error('Delete file error:', err);
    return res.status(500).json({ error: 'Failed to delete file.' });
  }
});
