# Engineering Guardrails

Standing rules for future PRs and AI-assisted edits in Zeqon.

1. **Normalize request paths before bypasses or allowlists.**
   - Normalize trailing slashes with `req.path.replace(/\/+$/, '') || '/'` (see `normalizeRequestPath` in `server/src/zeqonApp.ts`) before any route-specific middleware bypass, body-limit exemption, or path allowlist check so `/path` and `/path/` take the exact same middleware chain.

2. **Map global error handler responses strictly by status class.**
   - Never echo raw `err.message`, SQL errors, or stack traces to clients.
   - Use `mapUnhandledErrorResponse` in `server/src/zeqonApp.ts`:
     - `503` → `'Service temporarily unavailable.'`
     - `400–499` → `'Request rejected.'` (unless handled explicitly like `CorsOriginError`, `entity.too.large`, or `entity.parse.failed`)
     - All other `5xx` (or invalid statuses, clamped to `500`) → `'Internal server error.'`

3. **Run cheap checks before expensive work or row locks.**
   - Validate request payloads, check invite/entity existence, and run fast pre-checks (e.g., `SELECT id FROM users WHERE email = $1 OR handle = $2 LIMIT 1` in `POST /api/auth/signup`) *before* invoking memory-hard `scrypt` hashing or opening `FOR UPDATE` transactions.
   - Always keep database unique constraints (`23505`) and in-transaction checks as the authoritative race-condition guard.

4. **Defense-in-depth for non-idempotent and destructive offline mutations.**
   - Every new non-idempotent or destructive client mutation (auth, account lifecycle, squad membership, backups, avatar uploads/deletes, workspace wipes) must:
     1. Pass explicit `false, true` (`retried = false`, `skipOfflineEnqueue = true`) to `request(...)` in `client/src/lib/api.ts`, AND
     2. Be excluded by `isQueueableMutation` in `client/src/lib/offlineQueue.ts` (keep `QUEUEABLE_PREFIXES` strictly allowlisted).
   - Forward `skipOfflineEnqueue` across all recursive retries in `request(...)`.

5. **Preserve backward compatibility for DB schema and wire keys.**
   - When renaming UI copy, comments, or TypeScript-only symbols (e.g., `SquadMember` → `SquadUser`), keep existing Postgres table/column names (`squad_members`, `role = 'member'`), SQL migrations, and JSON/API wire keys (`members` on `/api/leaderboard/all`) unchanged unless performing a planned, versioned migration.
