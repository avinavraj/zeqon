# Zeqon

**Zeqon** is a holistic self-transformation SaaS operating system across 6 life pillars (**Physical, Mental, Business & Career, Skill Mastery, Discipline, Productivity**) built for close-knit competitive squads.

## Modules

1. **Dashboard** — Daily XP gauge, quick habit execution, pillar balance index, squad ladder snapshot, and priority gap alert.
2. **Habit Tracker** — Pillar-tagged daily habits, streaks, 7-day consistency matrix, and live XP awards.
3. **Workout Logger** — Strength/cardio/hybrid templates, sets/reps/weight volume tracking, and intensity-scaled XP.
4. **Goals** — Outcome milestones across life pillars with XP bounties and automatic completion tracking.
5. **Gaps** — Dual-engine diagnostics combining **Current vs. Target Self** benchmarks with **Auto-Detected Consistency Leaks**.
6. **Leaderboard** — 4-friend competitive squad ladder (All-Time XP, Weekly Sprint, Streak) with head-to-head pillar comparison and nudges.
7. **Achievements** — Common to Apex badges dynamically unlocked from live execution.
8. **Settings** — Identity, squad settings, active pillars, Mineral Ceramic (Light) / Obsidian Glass (Dark) themes, and Phase 2 Supabase readiness.

## Phase 1 & Phase 2 Architecture

- `client/` — React + TypeScript + Vite + Tailwind CSS (Neumorphism + Liquid Glass UI, **SF Pro / SFNS Pro** + **Bree Serif**)
- `server/` — Express API scaffold ready for **Phase 2** Supabase Auth, Postgres tables, and Row-Level Security.

## Local Development

```bash
npm run dev        # Starts React client on http://localhost:5173
npm run dev:server # Starts Express API scaffold on http://localhost:4000
npm run build      # Type-checks and builds production bundle
```
