# Zeqon

**Zeqon** is a holistic self-transformation SaaS operating system across 6 default (and customizable) life pillars (**Physical, Mental, Business & Career, Skill Mastery, Discipline, Productivity**) built for individuals and Top-4 competitive squads.

## Modules

1. **Dashboard** — Click-to-pin 24-block overall & per-pillar progress dial, weekly XP bar chart, quick daily protocol checklist, squad ladder snapshot, and priority gap alert.
2. **Habit Tracker** — Google Sheets-style habit matrix keyed to exact calendar dates (`YYYY-MM-DD`) with month/year calendar sync, per-habit editing, and live XP awards.
3. **Workout Logger** — Clean **Calisthenics** and **Yoga** session logger with automatic Personal Best (PR) detection and intensity-scaled XP.
4. **Goals** — Outcome milestones across life pillars with XP bounties and automatic completion tracking.
5. **Gaps** — Interactive **Current vs. Target Self** benchmark cards with **Auto-Detected Consistency Leaks** and direct module actions.
6. **Leaderboard** — Top-4 squad competition across **All-Time**, **Monthly**, **Weekly**, and **Streak** views with head-to-head pillar comparison and competitive nudges.
7. **Achievements** — 25 progression milestones from Small Wins to Apex Mastery, each awarding bonus XP upon unlock.
8. **Settings** — Identity, custom pillars & colors, habit edits, Mineral Ceramic (Light) / Obsidian Glass (Dark) themes, data reset/clear, and **Neon Postgres & Squad Sync**.

## Architecture

- `client/` — React + TypeScript + Vite + Tailwind CSS (Neumorphism + Liquid Glass UI, **SF Pro / SFNS Pro** + **Bree Serif**, Login / Sign Up + Local Mode fallback)
- `server/` — Express API backed by **Neon Postgres (Free Tier)** using `pg`, `scrypt` password hashing, HMAC-SHA256 JWT auth, and auto-migrated schema (`server/sql/schema.sql`).

## Neon Postgres Setup (Free Tier)

1. Create a free project in Neon and copy your pooled connection string.
2. Create `server/.env` from `server/.env.example`:

```bash
cp server/.env.example server/.env
```

3. Set `DATABASE_URL` and `JWT_SECRET` in `server/.env`:

```env
PORT=4000
DATABASE_URL=postgresql://<user>:<password>@<host>/<dbname>?sslmode=require
JWT_SECRET=replace-with-a-long-random-secret
```

4. Start the backend and frontend:

```bash
npm run dev:server # Starts Express + Neon Postgres API on http://localhost:4000
npm run dev        # Starts React client on http://localhost:5173
npm run build      # Type-checks and builds production client bundle
```

On first request against a configured `DATABASE_URL`, `server/src/lib/db.js` automatically applies `server/sql/schema.sql`. You can also click **Continue in Local Mode** on the Login page to run completely offline in browser `localStorage`.
