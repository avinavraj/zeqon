import type { z } from 'zod';
import { serverCache } from '../../lib/cache';
import { ensureSchema, getPool, query } from '../../lib/db';
import type {
  deletePillarSchema,
  settingsPatchSchema,
} from './settings.schema';

export type SettingsPatchInput = z.infer<typeof settingsPatchSchema>;
export type DeletePillarInput = z.infer<typeof deletePillarSchema>;

export async function patchSettingsEntity(
  uid: string,
  patch: SettingsPatchInput
): Promise<void> {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);

    const existing = await client.query<{
      theme: string;
      daily_xp_target: number;
      primary_practice: string;
      active_pillars: string[];
      pillar_configs: Record<string, unknown>;
      nudge_notifications: boolean;
      compact_sidebar: boolean;
      timezone: string | null;
      bio: string | null;
      social_links: Array<{ label: string; url: string }> | null;
    }>(`SELECT * FROM user_settings WHERE user_id = $1 LIMIT 1 FOR UPDATE`, [uid]);
    const cur = existing.rows[0];

    if (patch.displayName) {
      await client.query('UPDATE users SET display_name = $1 WHERE id = $2', [
        patch.displayName,
        uid,
      ]);
    }
    if (patch.handle) {
      const normalizedHandle = patch.handle
        .trim()
        .toLowerCase()
        .replace(/^@+/, '')
        .replace(/[^a-z0-9._-]/g, '');
      if (normalizedHandle.length < 3 || normalizedHandle.length > 32) {
        throw Object.assign(
          new Error('Handle must be 3–32 characters (letters, numbers, ".", "_", or "-").'),
          { statusCode: 400 }
        );
      }
      const taken = await client.query<{ id: string }>(
        'SELECT id FROM users WHERE LOWER(handle) = LOWER($1) AND id <> $2 LIMIT 1',
        [normalizedHandle, uid]
      );
      if (taken.rows.length > 0) {
        throw Object.assign(new Error('Handle is already in use.'), {
          statusCode: 409,
        });
      }
      await client.query('UPDATE users SET handle = $1 WHERE id = $2', [
        normalizedHandle,
        uid,
      ]);
    }
    if (patch.squadName && patch.squadName !== 'Solo Mode') {
      await client.query(
        `UPDATE squads SET name = $1
         WHERE id IN (
           SELECT squad_id FROM squad_members WHERE user_id = $2 AND role = 'owner'
         )`,
        [patch.squadName, uid]
      );
    }

    const nextConfigs =
      patch.pillarConfigs && Object.keys(patch.pillarConfigs).length > 0
        ? patch.pillarConfigs
        : cur?.pillar_configs && Object.keys(cur.pillar_configs).length > 0
          ? cur.pillar_configs
          : {};
    const configKeys = Object.keys(nextConfigs);
    const fallbackActive =
      configKeys.length > 0
        ? configKeys
        : [
            'physical',
            'mental',
            'business',
            'skill',
            'discipline',
            'productivity',
          ];
    const rawActive =
      Array.isArray(patch.activePillars) && patch.activePillars.length > 0
        ? patch.activePillars
        : Array.isArray(cur?.active_pillars) && cur.active_pillars.length > 0
          ? cur.active_pillars
          : fallbackActive;
    // Deduplicate and drop activePillars keys missing from pillarConfigs when configs exist
    const nextActive = Array.from(
      new Set(
        configKeys.length > 0
          ? rawActive.filter((k) => Object.prototype.hasOwnProperty.call(nextConfigs, k))
          : rawActive
      )
    );
    const finalActive = nextActive.length > 0 ? nextActive : fallbackActive;

    await client.query(
      `INSERT INTO user_settings (
         user_id, theme, daily_xp_target, primary_practice,
         active_pillars, pillar_configs, nudge_notifications, compact_sidebar,
         timezone, bio, social_links, updated_at
       ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11::jsonb,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         theme = EXCLUDED.theme,
         daily_xp_target = EXCLUDED.daily_xp_target,
         primary_practice = EXCLUDED.primary_practice,
         active_pillars = EXCLUDED.active_pillars,
         pillar_configs = EXCLUDED.pillar_configs,
         nudge_notifications = EXCLUDED.nudge_notifications,
         compact_sidebar = EXCLUDED.compact_sidebar,
         timezone = EXCLUDED.timezone,
         bio = EXCLUDED.bio,
         social_links = EXCLUDED.social_links,
         updated_at = NOW()`,
      [
        uid,
        patch.theme ?? cur?.theme ?? 'dark',
        patch.dailyXpTarget ?? cur?.daily_xp_target ?? 240,
        patch.primaryPractice ?? cur?.primary_practice ?? 'both',
        JSON.stringify(finalActive),
        JSON.stringify(nextConfigs),
        patch.nudgeNotifications ?? cur?.nudge_notifications ?? true,
        patch.compactSidebar ?? cur?.compact_sidebar ?? false,
        patch.timezone === undefined
          ? cur?.timezone ?? null
          : patch.timezone === null || patch.timezone === ''
            ? null
            : patch.timezone,
        patch.bio !== undefined ? patch.bio : cur?.bio ?? null,
        JSON.stringify(
          patch.socialLinks !== undefined
            ? patch.socialLinks
            : Array.isArray(cur?.social_links)
              ? cur.social_links
              : []
        ),
      ]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
  serverCache.invalidatePrefix('leaderboard:');
}

export async function deletePillarEntity(
  uid: string,
  pillarId: string,
  input: DeletePillarInput
): Promise<void> {
  if (input.fallbackPillar === pillarId) {
    throw Object.assign(new Error('Fallback pillar must differ from removed pillar.'), {
      statusCode: 400,
    });
  }
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [uid]);
    const curRes = await client.query<{
      active_pillars: string[];
      pillar_configs: Record<string, unknown>;
    }>(
      'SELECT active_pillars, pillar_configs FROM user_settings WHERE user_id = $1 LIMIT 1 FOR UPDATE',
      [uid]
    );
    const cur = curRes.rows[0];
    const baseConfigs =
      cur?.pillar_configs && Object.keys(cur.pillar_configs).length > 0
        ? { ...cur.pillar_configs }
        : { ...input.pillarConfigs };
    const baseActive =
      Array.isArray(cur?.active_pillars) && cur.active_pillars.length > 0
        ? [...cur.active_pillars]
        : [...input.activePillars];

    if (
      !Object.prototype.hasOwnProperty.call(baseConfigs, input.fallbackPillar) ||
      input.fallbackPillar === pillarId
    ) {
      throw Object.assign(new Error('Invalid fallback pillar.'), {
        statusCode: 400,
      });
    }

    delete baseConfigs[pillarId];
    const nextActive = baseActive.filter((p) => p !== pillarId);
    if (nextActive.length === 0) {
      throw Object.assign(new Error('At least one pillar must remain active.'), {
        statusCode: 400,
      });
    }

    for (const table of [
      'habits',
      'workouts',
      'workout_templates',
      'goals',
      'benchmarks',
      'todos',
      'focus_sessions',
    ] as const) {
      await client.query(
        `UPDATE ${table} SET pillar = $3 WHERE user_id = $1 AND pillar = $2`,
        [uid, pillarId, input.fallbackPillar]
      );
    }
    await client.query(
      `INSERT INTO user_settings (user_id, active_pillars, pillar_configs, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         active_pillars = EXCLUDED.active_pillars,
         pillar_configs = EXCLUDED.pillar_configs,
         updated_at = NOW()`,
      [uid, JSON.stringify(nextActive), JSON.stringify(baseConfigs)]
    );
    await client.query('COMMIT');
    serverCache.invalidatePrefix('leaderboard:');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
