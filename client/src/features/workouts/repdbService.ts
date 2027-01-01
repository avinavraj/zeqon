import { EXERCISE_CATALOG } from './exerciseCatalog';

// Pinned to immutable RepDB commit SHA for supply-chain & cache consistency
export const REPDB_CDN_BASE =
  'https://cdn.jsdelivr.net/gh/RepDB/exercise-dataset@b4b592fcb22bd74cb78ec177bd6ba670049b7f36';
const REPDB_JSON_URL = `${REPDB_CDN_BASE}/exercises.json`;
const REPDB_CACHE_KEY = 'zeqon_repdb_cache_v1';
const REPDB_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface RepDbExercise {
  id: string;
  name_en: string;
  description_en?: string;
  instructions_en?: string[];
  tips_en?: string[];
  category?: string;
  body_part?: string;
  equipment?: string;
  force_type?: string;
  mechanic?: string;
  difficulty?: string;
  primary_muscles?: string[];
  secondary_muscles?: string[];
  variation_group?: string;
  is_bodyweight?: boolean;
  is_unilateral?: boolean;
  images?: {
    flat?: {
      start?: string;
      peak?: string;
      main?: string;
    };
  };
}

let memoryCache: RepDbExercise[] | null = null;
let inflightPromise: Promise<RepDbExercise[]> | null = null;

export function resolveRepDbImageUrl(relPath?: string): string | null {
  if (!relPath || typeof relPath !== 'string') return null;
  const trimmed = relPath.trim();
  if (
    !trimmed ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.includes('?') ||
    trimmed.includes('#') ||
    /%2e|%2f|%5c/i.test(trimmed)
  ) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed.startsWith(`${REPDB_CDN_BASE}/`) ? trimmed : null;
  }
  const clean = trimmed.replace(/^\/+/, '');
  try {
    const resolved = new URL(clean, `${REPDB_CDN_BASE}/`).toString();
    return resolved.startsWith(`${REPDB_CDN_BASE}/`) ? resolved : null;
  } catch {
    return null;
  }
}

export function getExerciseFrames(ex: RepDbExercise): string[] {
  const flat = ex.images?.flat;
  if (!flat) return [];
  const start = resolveRepDbImageUrl(flat.start);
  const peak = resolveRepDbImageUrl(flat.peak);
  const main = resolveRepDbImageUrl(flat.main);
  if (start && peak) return [start, peak];
  if (main) return [main];
  if (start) return [start];
  if (peak) return [peak];
  return [];
}

const CALISTHENICS_EQUIPMENT = new Set([
  '',
  'none',
  'bodyweight',
  'body weight',
  'pull_up_bar',
  'pull-up bar',
  'pullup bar',
  'dip_bar',
  'dip bar',
  'dip_bars',
  'rings',
  'gymnastic_rings',
  'gymnastic rings',
  'parallettes',
  'resistance_band',
  'resistance band',
  'band',
  'yoga_mat',
  'mat',
  'box',
  'bench',
  'ab_wheel',
  'trx',
  'suspension_trainer',
]);

export function isCalisthenicsExercise(ex: RepDbExercise): boolean {
  if (ex.is_bodyweight === true) return true;
  const eq = (ex.equipment ?? '').trim().toLowerCase();
  if (CALISTHENICS_EQUIPMENT.has(eq)) {
    return (ex.category ?? '').toLowerCase() !== 'cardio' || eq === 'bodyweight';
  }
  return (
    eq.includes('pull') ||
    eq.includes('dip') ||
    eq.includes('ring') ||
    eq.includes('parallel') ||
    eq.includes('bodyweight')
  );
}

export function formatSlugLabel(raw?: string): string {
  if (!raw) return '';
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function suggestDefaultUnit(ex: RepDbExercise): 'reps' | 'sec' | 'min' {
  const force = (ex.force_type ?? '').toLowerCase();
  const cat = (ex.category ?? '').toLowerCase();
  const name = ex.name_en.toLowerCase();
  if (
    force === 'static' ||
    name.includes('hold') ||
    name.includes('plank') ||
    name.includes('hang') ||
    name.includes('l-sit') ||
    name.includes('handstand') ||
    name.includes('stretch') ||
    cat === 'stretching'
  ) {
    return 'sec';
  }
  return 'reps';
}

function buildOfflineFallback(): RepDbExercise[] {
  return EXERCISE_CATALOG.map((item) => ({
    id: item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name_en: item.name,
    category: item.category === 'yoga' ? 'stretching' : 'strength',
    equipment: item.category === 'yoga' ? 'yoga_mat' : 'bodyweight',
    is_bodyweight: true,
    force_type: item.unit === 'sec' || item.unit === 'min' ? 'static' : 'push',
  }));
}

function isValidStringArray(v: unknown): boolean {
  return v === undefined || (Array.isArray(v) && v.every((m) => typeof m === 'string'));
}

function isOptionalString(v: unknown): boolean {
  return v === undefined || typeof v === 'string';
}

function isValidRepDbExercise(x: unknown): x is RepDbExercise {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    r.id === '__proto__' ||
    typeof r.name_en !== 'string' ||
    !r.name_en.trim()
  ) {
    return false;
  }
  if (
    !isValidStringArray(r.primary_muscles) ||
    !isValidStringArray(r.secondary_muscles) ||
    !isValidStringArray(r.instructions_en) ||
    !isValidStringArray(r.tips_en)
  ) {
    return false;
  }
  if (
    !isOptionalString(r.equipment) ||
    !isOptionalString(r.category) ||
    !isOptionalString(r.force_type) ||
    !isOptionalString(r.body_part) ||
    !isOptionalString(r.difficulty) ||
    !isOptionalString(r.description_en) ||
    !isOptionalString(r.variation_group) ||
    (r.is_bodyweight !== undefined && typeof r.is_bodyweight !== 'boolean')
  ) {
    return false;
  }
  return true;
}

function readCachedExercises(): RepDbExercise[] | null {
  try {
    const raw = localStorage.getItem(REPDB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; exercises?: unknown };
    const now = Date.now();
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.savedAt > now ||
      !Array.isArray(parsed.exercises) ||
      parsed.exercises.length === 0 ||
      now - parsed.savedAt > REPDB_CACHE_TTL_MS
    ) {
      return null;
    }
    const valid = parsed.exercises.filter(isValidRepDbExercise);
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export async function loadRepDbExercises(): Promise<{
  exercises: RepDbExercise[];
  source: 'cdn' | 'cache' | 'fallback';
}> {
  if (memoryCache && memoryCache.length > 0) {
    return { exercises: memoryCache, source: 'cache' };
  }

  const stored = readCachedExercises();
  if (stored) {
    memoryCache = stored;
    return { exercises: stored, source: 'cache' };
  }

  if (!inflightPromise) {
    inflightPromise = fetch(REPDB_JSON_URL, {
      signal: AbortSignal.timeout(12000),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { exercises?: unknown } | unknown[];
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray((data as { exercises?: unknown })?.exercises)
            ? ((data as { exercises: unknown[] }).exercises)
            : [];
        const list = rawList.filter(isValidRepDbExercise);
        if (list.length === 0) throw new Error('Empty dataset');
        memoryCache = list;
        try {
          localStorage.setItem(
            REPDB_CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), exercises: list })
          );
        } catch {
          // quota full — keep in memory
        }
        return list;
      })
      .finally(() => {
        inflightPromise = null;
      });
  }

  try {
    const list = await inflightPromise;
    return { exercises: list, source: 'cdn' };
  } catch {
    const fb = buildOfflineFallback();
    return { exercises: fb, source: 'fallback' };
  }
}
