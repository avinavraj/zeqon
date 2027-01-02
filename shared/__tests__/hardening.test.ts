import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import {
  hashPasswordAsync,
  needsPasswordRehash,
  verifyPassword,
  verifyPasswordAsync,
} from '../../server/src/lib/auth';
import app, {
  mapUnhandledErrorResponse,
  normalizeRequestPath,
  shouldBypassDefaultJsonParser,
} from '../../server/src/zeqonApp';
import { isQueueableMutation } from '../../client/src/lib/offlineQueue';

test('path normalization & body-limit bypass treat /api/storage/avatar and trailing slashes identically', () => {
  assert.equal(normalizeRequestPath('/'), '/');
  assert.equal(normalizeRequestPath('///'), '/');
  assert.equal(normalizeRequestPath('/api/storage/avatar'), '/api/storage/avatar');
  assert.equal(normalizeRequestPath('/api/storage/avatar/'), '/api/storage/avatar');
  assert.equal(normalizeRequestPath('/api/storage/avatar///'), '/api/storage/avatar');

  assert.equal(shouldBypassDefaultJsonParser('POST', '/api/storage/avatar'), true);
  assert.equal(shouldBypassDefaultJsonParser('POST', '/api/storage/avatar/'), true);
  assert.equal(shouldBypassDefaultJsonParser('POST', '/api/storage/avatar///'), true);
  assert.equal(shouldBypassDefaultJsonParser('post', '/api/storage/avatar/'), true);
  assert.equal(shouldBypassDefaultJsonParser('DELETE', '/api/storage/avatar'), false);
  assert.equal(shouldBypassDefaultJsonParser('GET', '/api/storage/avatar'), false);
  assert.equal(shouldBypassDefaultJsonParser('POST', '/api/habits'), false);
  assert.equal(shouldBypassDefaultJsonParser('POST', '/api/storage/avatar/extra'), false);
});

test('POST /api/storage/avatar and /api/storage/avatar/ both bypass the 512kb parser while other routes return 413', async () => {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const bigBody = JSON.stringify({ pad: 'a'.repeat(600 * 1024) });

  try {
    const postBig = async (routePath: string) => {
      const res = await fetch(`${baseUrl}${routePath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: bigBody,
      });
      return res.status;
    };

    const avatarNoSlash = await postBig('/api/storage/avatar');
    const avatarWithSlash = await postBig('/api/storage/avatar/');
    const habitsStatus = await postBig('/api/habits');

    // Both avatar routes bypass the 512kb parser and hit route-level auth (401/503), never 413
    assert.notEqual(avatarNoSlash, 413);
    assert.notEqual(avatarWithSlash, 413);
    assert.equal(avatarNoSlash, avatarWithSlash);
    // Normal JSON routes still enforce the 512kb global parser limit
    assert.equal(habitsStatus, 413);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('global error handler maps 4xx, 503, 5xx, and invalid statuses without leaking internal messages', () => {
  const secretLeak = { status: 400, message: 'SQLSTATE 23505 secret column users.email' };
  assert.deepEqual(mapUnhandledErrorResponse(secretLeak), {
    status: 400,
    error: 'Request rejected.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ status: 403 }), {
    status: 403,
    error: 'Request rejected.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ status: 422 }), {
    status: 422,
    error: 'Request rejected.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ status: 503 }), {
    status: 503,
    error: 'Service temporarily unavailable.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ status: 500 }), {
    status: 500,
    error: 'Internal server error.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ status: 999 }), {
    status: 500,
    error: 'Internal server error.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ type: 'entity.too.large' }), {
    status: 413,
    error: 'Payload exceeds allowed size limit.',
  });
  assert.deepEqual(mapUnhandledErrorResponse({ type: 'entity.parse.failed' }), {
    status: 400,
    error: 'Malformed JSON body.',
  });
});

test('POST /signup checks duplicate email/handle before invoking hashPasswordAsync and preserves 23505 guards', () => {
  const authRoutesPath = path.resolve(
    process.cwd(),
    'server/src/modules/auth/auth.routes.ts'
  );
  const src = fs.readFileSync(authRoutesPath, 'utf8');
  const signupStart = src.indexOf("authRouter.post('/signup'");
  assert.ok(signupStart >= 0, 'signup route not found');
  const signupBody = src.slice(signupStart, src.indexOf("authRouter.post('/login'"));

  const inviteCheckIdx = signupBody.indexOf(
    'SELECT id FROM squads WHERE invite_code = $1 LIMIT 1'
  );
  const dupCheckIdx = signupBody.indexOf(
    'SELECT id FROM users WHERE email = $1 OR handle = $2 LIMIT 1'
  );
  const hashIdx = signupBody.indexOf('await hashPasswordAsync(password)');

  assert.ok(inviteCheckIdx > 0, 'invite check missing before hash');
  assert.ok(dupCheckIdx > 0, 'pre-hash duplicate email/handle check missing');
  assert.ok(hashIdx > 0, 'hashPasswordAsync call missing');
  assert.ok(
    inviteCheckIdx < hashIdx && dupCheckIdx < hashIdx,
    'invite and duplicate email/handle checks must execute before hashPasswordAsync'
  );
  // Pre-hash duplicate check runs outside `if (inviteCode)` so both branches are covered
  const branchIfInvite = signupBody.indexOf('if (!inviteCode)');
  assert.ok(dupCheckIdx < branchIfInvite, 'duplicate check must cover both with and without inviteCode');
  assert.ok(signupBody.includes('res.status(409)'), 'duplicate pre-check must return 409');
  assert.ok(signupBody.includes("code === '23505'"), '23505 race-condition safety net must remain');
});

test('offline queue safety: non-idempotent and destructive mutations are excluded by both isQueueableMutation and api.ts', () => {
  const blocked: Array<[string, string]> = [
    ['/api/squad/join', 'POST'],
    ['/api/squad/create', 'POST'],
    ['/api/squad/leave', 'POST'],
    ['/api/squad/rotate-invite', 'POST'],
    ['/api/squad/quests/qst-123', 'DELETE'],
    ['/api/workspace/backups', 'POST'],
    ['/api/workspace/backups/bak-123/restore', 'POST'],
    ['/api/workspace/clear', 'POST'],
    ['/api/workspace/reset-progress', 'POST'],
    ['/api/workspace/demo', 'POST'],
    ['/api/storage/avatar', 'POST'],
    ['/api/storage/avatar', 'DELETE'],
    ['/api/auth/signup', 'POST'],
    ['/api/auth/login', 'POST'],
    ['/api/auth/logout', 'POST'],
    ['/api/auth/logout-all', 'POST'],
    ['/api/auth/account', 'DELETE'],
  ];
  for (const [route, method] of blocked) {
    assert.equal(
      isQueueableMutation(route, method),
      false,
      `${method} ${route} must never be offline-queueable`
    );
  }

  // Normal idempotent entity mutations remain queueable
  assert.equal(isQueueableMutation('/api/habits', 'POST'), true);
  assert.equal(isQueueableMutation('/api/todos/todo-1', 'PATCH'), true);
  assert.equal(isQueueableMutation('/api/workouts', 'POST'), true);

  // Verify every corresponding call site in client/src/lib/api.ts passes explicit (false, true)
  const apiSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'client/src/lib/api.ts'),
    'utf8'
  );
  const mustPassSkip = [
    "'/api/auth/signup'",
    "'/api/auth/login'",
    "'/api/auth/logout'",
    "'/api/auth/logout-all'",
    "'/api/auth/account'",
    "'/api/workspace/clear'",
    "'/api/workspace/demo'",
    "'/api/workspace/reset-progress'",
    "'/api/squad/join'",
    "'/api/squad/create'",
    "'/api/squad/leave'",
    "'/api/squad/rotate-invite'",
    '`/api/squad/quests/${encodeURIComponent(id)}`',
    "'/api/workspace/backups'",
    '`/api/workspace/backups/${encodeURIComponent(id)}/restore`',
    "'/api/storage/avatar'",
  ];
  for (const token of mustPassSkip) {
    let idx = apiSrc.indexOf(token);
    assert.ok(idx >= 0, `missing ${token} in api.ts`);
    if (token === "'/api/workspace/backups'") {
      // Skip the GET listBackups call; verify the POST createBackup call
      const postIdx = apiSrc.indexOf("'/api/workspace/backups', { method: 'POST' }");
      assert.ok(postIdx >= 0, 'createBackup POST call not found');
      idx = postIdx;
    }
    if (token === "'/api/storage/avatar'") {
      const firstIdx = apiSrc.indexOf(token);
      const secondIdx = apiSrc.indexOf(token, firstIdx + 1);
      assert.ok(secondIdx > firstIdx, 'removeAvatar DELETE call not found');
      assert.match(apiSrc.slice(firstIdx, firstIdx + 200), /,\s*false,\s*true\s*\)/);
      assert.match(apiSrc.slice(secondIdx, secondIdx + 200), /,\s*false,\s*true\s*\)/);
      continue;
    }
    const nextReq = apiSrc.indexOf('request<', idx);
    const snippet = apiSrc.slice(idx, nextReq > idx ? nextReq : idx + 2500);
    assert.match(
      snippet,
      /,\s*false,\s*true\s*\)/,
      `${token} must pass explicit false, true (retried, skipOfflineEnqueue)`
    );
  }
});

test('legacy salt:hex scrypt hashes (p=1) remain verifiable and trigger lazy rehash to p=5', async () => {
  const pw = 'CorrectHorseBatteryStaple!99';
  const salt = crypto.randomBytes(16).toString('hex');
  const legacyDerived = crypto
    .scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
    .toString('hex');
  const legacyColonHash = `${salt}:${legacyDerived}`;
  const modernP1Hash = `scrypt$16384$8$1$${salt}$${legacyDerived}`;

  assert.equal(verifyPassword(pw, legacyColonHash), true);
  assert.equal(await verifyPasswordAsync(pw, legacyColonHash), true);
  assert.equal(await verifyPasswordAsync('wrong-password', legacyColonHash), false);
  assert.equal(needsPasswordRehash(legacyColonHash), true);

  assert.equal(await verifyPasswordAsync(pw, modernP1Hash), true);
  assert.equal(needsPasswordRehash(modernP1Hash), true);

  const modernP5Hash = await hashPasswordAsync(pw);
  assert.match(modernP5Hash, /^scrypt\$16384\$8\$5\$/);
  assert.equal(await verifyPasswordAsync(pw, modernP5Hash), true);
  assert.equal(await verifyPasswordAsync('wrong-password', modernP5Hash), false);
  assert.equal(needsPasswordRehash(modernP5Hash), false);
});
