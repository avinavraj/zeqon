import { Router } from 'express';

export const moduleRouter = Router();

const MODULES = [
  'dashboard',
  'habits',
  'leaderboard',
  'achievements',
  'gaps',
  'goals',
  'workouts',
  'settings',
];

/**
 * Phase 1 stub endpoint for module readiness.
 * Phase 2 will wire each route to Supabase Postgres tables with Row-Level Security.
 */
moduleRouter.get('/status', (_req, res) => {
  res.json({
    phase: 'Phase 1 — Interactive Client Store (Phase 2 Supabase Ready)',
    modules: MODULES,
  });
});

for (const mod of MODULES) {
  moduleRouter.get(`/${mod}`, (_req, res) => {
    res.json({
      module: mod,
      persistence: 'client-local-phase-1',
      nextPhase: 'supabase-postgres-rls',
    });
  });
}
