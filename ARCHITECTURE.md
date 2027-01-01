# Zeqon Architecture Guide

A concise onboarding map for engineers working on Zeqon.

![Zeqon System Architecture](./docs/architecture.svg)

*Diagram source: [`docs/architecture.mmd`](./docs/architecture.mmd)*

## Monorepo Layout

```text
zeqon/
├── client/          # React 18 + Vite 6 + Tailwind CSS v3 + TanStack Query
│   ├── public/      # Static assets, 404.html, PWA manifest & service worker
│   └── src/
│       ├── main.tsx     # Entrypoint + prod service worker registration
│       ├── app/         # App.tsx, routes.ts, ModuleErrorBoundary, providers/ZeqonContext
│       ├── components/  # Shared UI only (icons, layout, realtime, ui primitives)
│       ├── features/    # One folder per module (UI + hooks + helpers + index.ts barrel)
│       │   ├── auth/          # AuthPage, useAccountActions
│       │   ├── dashboard/     # DashboardModule, DashboardCharts
│       │   ├── habits/        # HabitsModule, HabitCarryOverBanner, HabitQuickAddBar, useHabitActions
│       │   ├── todos/         # TodosModule, CalendarLogSidebar, DayAgendaPanel, HorizonsListPanel, todosMeta, usePlannerActions
│       │   ├── workouts/      # WorkoutsModule
│       │   ├── goals/         # GoalsModule
│       │   ├── gaps/          # GapsModule
│       │   ├── leaderboard/   # LeaderboardModule
│       │   ├── achievements/  # AchievementsModule
│       │   ├── profile/       # ProfileModule, ContributionHeatmap
│       │   └── settings/      # SettingsModule + Profile, Pillar, SurfacePractice, DataExport, DataDangerZone, AccountSquad cards
│       ├── lib/         # api, deriveMetrics, hydrateWorkspace, seedData
│       └── types/       # Re-exports shared/types.ts
├── server/          # Express 4 API bundled with esbuild for Vercel serverless
│   ├── api/index.js # Vercel entrypoint
│   ├── sql/         # Base schema + ordered migrations (001–010)
│   └── src/
│       ├── zeqonApp.ts  # Express app assembly (mounts domain modules)
│       ├── localEntry.ts
│       ├── modules/     # One folder per domain (routes + schema + repo/service side-by-side)
│       │   ├── auth/        # auth.routes, auth.schema
│       │   ├── habits/      # habits.routes, habits.schema, habits.repo
│       │   ├── todos/       # todos.routes, todos.schema, todos.repo
│       │   ├── workouts/    # workouts.routes, workouts.schema, workouts.repo
│       │   ├── goals/       # goals.routes, goals.schema, goals.repo
│       │   ├── benchmarks/  # benchmarks.routes, benchmarks.schema, benchmarks.repo
│       │   ├── settings/    # settings.routes, settings.schema, settings.repo
│       │   ├── workspace/   # workspace.routes, workspace.schema, workspace.service
│       │   ├── squad/       # squad.routes, squad.schema, squad.service
│       │   ├── leaderboard/ # leaderboard.routes, leaderboard.service
│       │   ├── storage/     # storage.routes, storage.schema
│       │   └── realtime/    # realtime.routes
│       ├── lib/         # Shared infra (auth, db, migrator, cache, logger, repoHelpers, validationHelpers, storage, realtime, env)
│       ├── middleware/  # security headers, DB-backed rate limiter, requireAuth + CSRF
│       └── scripts/     # migrate.ts
├── shared/          # Single source of truth for constants, date utils, scoring, and TS types
└── vercel.json      # Vercel services routing + SPA security headers
```

### Module Conventions
1. **Change one feature → open one folder** on both `client/src/features/<mod>/` and `server/src/modules/<domain>/`.
2. **Import direction:** `shared` → `lib` / `components` → `features` / `modules` → `app` / `zeqonApp.ts` (import other client features through their `index.ts` barrel).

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
   - Ordered SQL files in `server/sql/migrations/` (`001`→`010`) tracked in `schema_migrations`.
   - Serialized across cold starts via Postgres advisory lock (`pg_advisory_lock`) with `lock_timeout` and `statement_timeout`.
   - Always update both `server/sql/migrations/00N_*.sql` and the matching entry in `server/src/lib/migrator.ts` and `server/sql/schema.sql`.

## Security Baseline
- **Passwords:** async `crypto.scrypt` (`scrypt$N$r$p$salt$hash`, backwards-compatible with legacy `salt:hash`); signup/reset enforce `>= 10` chars.
- **Sessions & CSRF:** 256-bit opaque session tokens stored SHA-256 hashed in Postgres; `HttpOnly` + `SameSite=Lax` cookie; triple-check CSRF (`X-CSRF-Token` header === cookie === DB token) + `Origin`/`Referer` check on mutations.
- **Rate Limits:** Auth/account security limiters (`signup`, `login`, `reset`, `deleteAccount`) stay Postgres-backed (`store: 'db'`); hot `apiGlobalLimiter` & `entityWriteLimiter` use bounded LRU in-memory limiting (`store: 'memory'`) to minimize WAL churn.
- **Client storage:** `localStorage` caches only lightweight `state.settings` (`zeqon_settings_v1`) while authenticated and wipes both settings and legacy full-state keys on logout, account deletion, `clearAllData`, and `401`/`403`.
- **SQL & Uploads:** 100% parameterized queries; idempotent entity creates (`ON CONFLICT (id) DO NOTHING`, `200` on same-user retry, `409` on cross-user conflict); avatar uploads validated by magic bytes, 2 MB cap, server-generated UUID keys, and 1h presigned URLs.
- **URL Routing:** History API routes (`/dashboard`, `/todos`, `/habits`, `/workouts`, `/goals`, `/gaps`, `/leaderboard`, `/achievements`, `/profile`, `/u/:handle`, `/settings`, `/terms`, `/privacy`, `/cookies`, `/403`, `/500`, custom `404`).
