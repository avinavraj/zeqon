# Zeqon Architecture Guide

A concise onboarding map for engineers working on Zeqon.

## Monorepo Layout

```text
zeqon/
├── client/          # React 18 + Vite 6 + Tailwind CSS v3 + TanStack Query
│   ├── public/      # Static assets, 404.html, PWA manifest & service worker
│   └── src/
│       ├── components/  # Reusable UI primitives, layout shell, icons, realtime
│       ├── context/     # ZeqonContext (auth, state, sync queue, derived metrics)
│       ├── features/    # Module views (dashboard, todos, habits, workouts, goals, gaps, leaderboard, achievements, settings, auth)
│       ├── hooks/       # Domain actions (useHabitActions, usePlannerActions, useAccountActions)
│       ├── services/    # Typed API client (cookie auth + CSRF)
│       └── utils/       # Pure state hydration & derived metrics selectors
├── server/          # Express 4 API bundled with esbuild for Vercel serverless
│   ├── api/index.js # Vercel entrypoint
│   ├── sql/         # Base schema + ordered migrations (001–005)
│   └── src/
│       ├── lib/     # auth, db (TLS verify-full), migrator (advisory lock), validation (Zod), storage, realtime, logger, cache
│       ├── middleware/  # security headers, DB-backed rate limiter, requireAuth + CSRF
│       ├── routes/      # HTTP route handlers
│       └── services/    # Domain logic & entity repositories
│           └── entities/  # todoRepo, habitRepo, workoutRepo, goalRepo, benchmarkRepo, settingsRepo
├── shared/          # Single source of truth for constants, date utils, scoring, and TS types
└── vercel.json      # Vercel services routing + SPA security headers
```

## Local Development

```bash
npm run dev          # Starts client (:5173) and API (:4000) concurrently
npm run typecheck    # Typechecks root, server, and builds client
npm run build        # Builds server (esbuild node22) and client (vite)
npm run db:migrate   # Applies pending SQL migrations manually
```

### Required Server Environment Variables
- `DATABASE_URL` / `DATABASE_URL_UNPOOLED` — Neon Postgres connection strings (non-local hosts enforce `sslmode=verify-full`)
- `CLIENT_ORIGINS` (optional) — comma-separated allowed CORS/CSRF origins
- `TRUST_PROXY_HOPS` (optional) — reverse-proxy hop count (defaults to `1`)
- Object storage & Neon Realtime vars — see `server/.env.example`

## Core Domain Invariants

1. **Monthly Data Isolation (`month_key` `YYYY-MM`):**
   - `habits`, `benchmarks`, `goals`, and `daily`/`weekly`/`monthly` `todos` carry a `month_key`.
   - Editing, reordering, or deleting inside one month never mutates another month.
   - Carrying habits into a new month (`POST /api/habits/copy-month`) clones rows with fresh IDs while preserving `lineage_id` so streaks continue seamlessly across month/year boundaries (e.g., Dec 31 → Jan 1).
   - `getHabitEffectiveMissDates()` clamps automatic missed-day penalties strictly within `[max(EPOCH_START_KEY, createdAt, monthStart), min(todayKey, monthEnd)]`.
2. **Server-Authoritative XP:**
   - Fixed XP values live in `shared/constants.ts` and are enforced server-side on both writes and reads (`FIXED_HABIT_XP`, `FIXED_GOAL_XP`, `FIXED_MILESTONE_XP`, `getFixedWorkoutXp`).
   - `totalXp` sums all months; `monthlyXp` sums only the current month.
   - Squad #1 Crown bonus (`+50 XP`) applies only in real squads with `>= 2` members.
3. **Database Migrations:**
   - Ordered SQL files in `server/sql/migrations/` (`001`→`005`) tracked in `schema_migrations`.
   - Serialized across cold starts via Postgres advisory lock (`pg_advisory_lock`).
   - Always update both `server/sql/migrations/00N_*.sql` and the matching entry in `server/src/lib/migrator.ts` and `server/sql/schema.sql`.

## Security Baseline
- **Passwords:** async `crypto.scrypt` (`scrypt$N$r$p$salt$hash`, backwards-compatible with legacy `salt:hash`); signup/reset enforce `>= 10` chars.
- **Sessions & CSRF:** 256-bit opaque session tokens stored SHA-256 hashed in Postgres; `HttpOnly` + `SameSite=Lax` cookie; triple-check CSRF (`X-CSRF-Token` header === cookie === DB token) + `Origin`/`Referer` check on mutations.
- **Client storage:** `localStorage` caches workspace state only while authenticated and is wiped on logout / `401` / `403`.
- **SQL & Uploads:** 100% parameterized queries; avatar uploads validated by magic bytes, 2 MB cap, server-generated UUID keys, and 1h presigned URLs.
- **URL Routing:** History API routes (`/dashboard`, `/todos`, `/habits`, `/workouts`, `/goals`, `/gaps`, `/leaderboard`, `/achievements`, `/settings`, `/403`, `/500`, custom `404`).
