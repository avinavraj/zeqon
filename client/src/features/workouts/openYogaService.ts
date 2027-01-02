import type { RepDbExercise } from './repdbService';
import { YOGA_TRACKS } from './yogaTreesData';

// Pinned to immutable open-yoga-poses commit SHA for supply-chain & cache consistency
// License: CC BY-SA 4.0 (catalog & pose data), CC0 (3D character bodies), MIT (viewer)
export const OPEN_YOGA_COMMIT = '36b699fb4c7b05d707094539077a7270bc07f11e';
export const OPEN_YOGA_CDN_BASE = `https://cdn.jsdelivr.net/gh/syntithenai/open-yoga-poses@${OPEN_YOGA_COMMIT}`;
export const OPEN_YOGA_REPO_URL = 'https://github.com/syntithenai/open-yoga-poses';
const OPEN_YOGA_CATALOG_URL = `${OPEN_YOGA_CDN_BASE}/catalog.json`;
const OPEN_YOGA_CACHE_KEY = 'zeqon_open_yoga_cache_v1';
const OPEN_YOGA_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const SAFE_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

export interface YogaCharacterPalette {
  skin: [number, number, number];
  top: [number, number, number];
  bottom: [number, number, number];
  hair: [number, number, number];
}

export interface YogaCharacter {
  id: string;
  label: string;
  palette: YogaCharacterPalette;
}

export const OPEN_YOGA_CHARACTERS: YogaCharacter[] = [
  {
    id: 'priya',
    label: 'Priya',
    palette: {
      skin: [174, 118, 80],
      hair: [24, 18, 16],
      top: [150, 50, 90],
      bottom: [40, 38, 56],
    },
  },
  {
    id: 'ravi',
    label: 'Ravi',
    palette: {
      skin: [170, 114, 78],
      hair: [48, 42, 40],
      top: [176, 92, 40],
      bottom: [46, 52, 60],
    },
  },
  {
    id: 'amara',
    label: 'Amara',
    palette: {
      skin: [110, 70, 46],
      hair: [22, 18, 16],
      top: [196, 84, 52],
      bottom: [44, 40, 56],
    },
  },
  {
    id: 'kenji',
    label: 'Kenji',
    palette: {
      skin: [234, 194, 152],
      hair: [30, 24, 22],
      top: [40, 110, 90],
      bottom: [50, 52, 60],
    },
  },
  {
    id: 'mia',
    label: 'Mia',
    palette: {
      skin: [226, 182, 152],
      hair: [120, 82, 46],
      top: [38, 120, 130],
      bottom: [52, 50, 70],
    },
  },
  {
    id: 'diego',
    label: 'Diego',
    palette: {
      skin: [194, 140, 98],
      hair: [34, 24, 18],
      top: [170, 40, 48],
      bottom: [44, 46, 54],
    },
  },
];

const ALLOWED_CHARACTER_IDS = new Set([
  'joe',
  'amara',
  'kenji',
  'mia',
  'priya',
  'ravi',
  'grace',
  'kwame',
  'diego',
  'lucia',
  'omar',
  'linh',
]);

export type YogaPoseCategory =
  | 'standing'
  | 'floor'
  | 'arm-balance'
  | 'inversion'
  | 'chair'
  | 'breath'
  | 'transition';

export interface YogaCatalogPose {
  id: string;
  name: string;
  sanskrit?: string;
  altNames?: string[];
  category?: string;
  difficulty?: number;
  muscles?: string[];
  drishti?: string;
  basePoseId?: string;
  description?: string;
  goodFor?: string;
  breathCue?: string;
  props?: string[];
  modifications?: string[];
  deepen?: string[];
  avoidIf?: string[];
  commonMistakes?: string[];
  alignmentCues?: string[];
  defaultHoldSec?: number;
  /** False for offline fallback rows sourced from local YOGA_TRACKS */
  has3D?: boolean;
}

export interface YogaPoseDoc {
  format: 'yoga-pose/1';
  pose: string;
  rig?: string;
  bones: Record<string, [number, number, number, number]>;
  restAxes?: Record<string, [number, number, number]>;
  root?: {
    head: [number, number, number];
  };
}

let catalogMemoryCache: YogaCatalogPose[] | null = null;
let catalogInflight: Promise<YogaCatalogPose[]> | null = null;
const poseDocCache = new Map<string, YogaPoseDoc>();
const poseDocInflight = new Map<string, Promise<YogaPoseDoc | null>>();

export function resolveYogaPoseUrl(id: string): string | null {
  if (!id || typeof id !== 'string') return null;
  const trimmed = id.trim();
  if (!SAFE_SLUG_RE.test(trimmed)) return null;
  const resolved = `${OPEN_YOGA_CDN_BASE}/poses/${trimmed}.json`;
  return resolved.startsWith(`${OPEN_YOGA_CDN_BASE}/poses/`) ? resolved : null;
}

export function resolveYogaCharacterUrl(charId: string): string | null {
  if (!charId || typeof charId !== 'string') return null;
  const trimmed = charId.trim();
  if (!SAFE_SLUG_RE.test(trimmed) || !ALLOWED_CHARACTER_IDS.has(trimmed)) {
    return null;
  }
  const resolved = `${OPEN_YOGA_CDN_BASE}/characters/${trimmed}.glb`;
  return resolved.startsWith(`${OPEN_YOGA_CDN_BASE}/characters/`)
    ? resolved
    : null;
}

export function formatYogaCategory(raw?: string): string {
  if (!raw) return 'General';
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatYogaDifficultyLabel(level?: number): string {
  if (typeof level !== 'number' || !Number.isFinite(level)) return '';
  if (level <= 1) return 'Gentle';
  if (level === 2) return 'Beginner';
  if (level === 3) return 'Intermediate';
  if (level === 4) return 'Advanced';
  return 'Master';
}

export function yogaDifficultyBucket(
  level?: number
): 'beginner' | 'intermediate' | 'advanced' | 'unknown' {
  if (typeof level !== 'number' || !Number.isFinite(level)) return 'unknown';
  if (level <= 2) return 'beginner';
  if (level === 3) return 'intermediate';
  return 'advanced';
}

export function formatYogaHold(sec?: number): string {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) {
    return '30s hold';
  }
  if (sec >= 60 && sec % 60 === 0) {
    return `${sec / 60} min hold`;
  }
  return `${Math.round(sec)}s hold`;
}

/** Filters out upstream strings truncated mid-sentence without punctuation. */
export function cleanGoodForText(
  goodFor?: string,
  description?: string
): string | null {
  if (!goodFor) return null;
  const trimmed = goodFor.trim();
  if (!trimmed) return null;
  if (description && description.trim().startsWith(trimmed.slice(0, 60))) {
    return null;
  }
  if (trimmed.length >= 115 && !/[.!?)]$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function yogaPoseToRepDbExercise(pose: YogaCatalogPose): RepDbExercise {
  const level = yogaDifficultyBucket(pose.difficulty);
  return {
    id: `yoga-${pose.id}`,
    name_en: pose.name,
    description_en: pose.description,
    instructions_en: pose.alignmentCues,
    tips_en:
      pose.commonMistakes && pose.commonMistakes.length > 0
        ? pose.commonMistakes
        : pose.breathCue
          ? [pose.breathCue]
          : undefined,
    category: 'stretching',
    body_part: pose.category ? formatYogaCategory(pose.category).toLowerCase() : 'full body',
    equipment: 'yoga_mat',
    force_type: 'static',
    difficulty: level === 'unknown' ? undefined : level,
    primary_muscles: pose.muscles,
    variation_group: pose.basePoseId,
    is_bodyweight: true,
  };
}

function isValidStringArray(v: unknown): boolean {
  return (
    v === undefined || (Array.isArray(v) && v.every((item) => typeof item === 'string'))
  );
}

function isOptionalString(v: unknown): boolean {
  return v === undefined || typeof v === 'string';
}

function isValidYogaCatalogPose(x: unknown): x is YogaCatalogPose {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  if (
    typeof r.id !== 'string' ||
    !SAFE_SLUG_RE.test(r.id) ||
    typeof r.name !== 'string' ||
    !r.name.trim()
  ) {
    return false;
  }
  if (
    !isOptionalString(r.sanskrit) ||
    !isOptionalString(r.category) ||
    !isOptionalString(r.drishti) ||
    !isOptionalString(r.basePoseId) ||
    !isOptionalString(r.description) ||
    !isOptionalString(r.goodFor) ||
    !isOptionalString(r.breathCue)
  ) {
    return false;
  }
  if (
    !isValidStringArray(r.altNames) ||
    !isValidStringArray(r.muscles) ||
    !isValidStringArray(r.props) ||
    !isValidStringArray(r.modifications) ||
    !isValidStringArray(r.deepen) ||
    !isValidStringArray(r.avoidIf) ||
    !isValidStringArray(r.commonMistakes) ||
    !isValidStringArray(r.alignmentCues)
  ) {
    return false;
  }
  if (
    r.difficulty !== undefined &&
    (typeof r.difficulty !== 'number' || !Number.isFinite(r.difficulty))
  ) {
    return false;
  }
  if (
    r.defaultHoldSec !== undefined &&
    (typeof r.defaultHoldSec !== 'number' || !Number.isFinite(r.defaultHoldSec))
  ) {
    return false;
  }
  return true;
}

function isFiniteTuple(v: unknown, length: number): v is number[] {
  return (
    Array.isArray(v) &&
    v.length === length &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

function isSafeKey(key: string): boolean {
  return key !== '__proto__' && key !== 'constructor' && key !== 'prototype';
}

function isValidYogaPoseDoc(x: unknown): x is YogaPoseDoc {
  if (!x || typeof x !== 'object') return false;
  const r = x as Record<string, unknown>;
  if (r.format !== 'yoga-pose/1' || typeof r.pose !== 'string') return false;
  if (!r.bones || typeof r.bones !== 'object' || Array.isArray(r.bones)) {
    return false;
  }
  const boneEntries = Object.entries(r.bones as Record<string, unknown>);
  if (boneEntries.length === 0) return false;
  for (const [k, v] of boneEntries) {
    if (!isSafeKey(k) || !isFiniteTuple(v, 4)) return false;
  }
  if (r.restAxes !== undefined) {
    if (
      !r.restAxes ||
      typeof r.restAxes !== 'object' ||
      Array.isArray(r.restAxes)
    ) {
      return false;
    }
    for (const [k, v] of Object.entries(r.restAxes as Record<string, unknown>)) {
      if (!isSafeKey(k) || !isFiniteTuple(v, 3)) return false;
    }
  }
  if (r.root !== undefined) {
    if (!r.root || typeof r.root !== 'object') return false;
    const root = r.root as Record<string, unknown>;
    if (!isFiniteTuple(root.head, 3)) return false;
  }
  return true;
}

function buildOfflineYogaFallback(): YogaCatalogPose[] {
  const seen = new Set<string>();
  const out: YogaCatalogPose[] = [];
  for (const track of YOGA_TRACKS) {
    for (const node of track.nodes) {
      const slug = node.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (!slug || seen.has(slug) || !SAFE_SLUG_RE.test(slug)) continue;
      seen.add(slug);
      out.push({
        id: slug,
        name: node.name,
        sanskrit: node.sanskrit,
        altNames: node.aliases,
        category:
          track.id === 'standing'
            ? 'standing'
            : track.id === 'inversions' || track.id === 'arm-balances'
              ? 'arm-balance'
              : 'floor',
        difficulty:
          node.tier === 'beginner'
            ? 2
            : node.tier === 'intermediate'
              ? 3
              : 4,
        alignmentCues: node.cue ? [node.cue] : undefined,
        defaultHoldSec:
          node.unit === 'min'
            ? node.targetValue * 60
            : node.unit === 'sec'
              ? node.targetValue
              : 30,
        has3D: false,
      });
    }
  }
  return out;
}

function readCachedCatalog(): YogaCatalogPose[] | null {
  try {
    const raw = localStorage.getItem(OPEN_YOGA_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: unknown; poses?: unknown };
    const now = Date.now();
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      !Number.isFinite(parsed.savedAt) ||
      parsed.savedAt > now ||
      !Array.isArray(parsed.poses) ||
      parsed.poses.length === 0 ||
      now - parsed.savedAt > OPEN_YOGA_CACHE_TTL_MS
    ) {
      return null;
    }
    const valid = parsed.poses.filter(isValidYogaCatalogPose);
    return valid.length > 0 ? valid : null;
  } catch {
    return null;
  }
}

export async function loadOpenYogaCatalog(): Promise<{
  poses: YogaCatalogPose[];
  source: 'cdn' | 'cache' | 'fallback';
}> {
  if (catalogMemoryCache && catalogMemoryCache.length > 0) {
    return { poses: catalogMemoryCache, source: 'cache' };
  }

  const stored = readCachedCatalog();
  if (stored) {
    catalogMemoryCache = stored;
    return { poses: stored, source: 'cache' };
  }

  if (!catalogInflight) {
    catalogInflight = fetch(OPEN_YOGA_CATALOG_URL, {
      signal: AbortSignal.timeout(12000),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as unknown;
        const rawList = Array.isArray(data) ? data : [];
        const list = rawList
          .filter(isValidYogaCatalogPose)
          .map((pose) => ({ ...pose, has3D: true }));
        if (list.length === 0) throw new Error('Empty yoga catalog');
        catalogMemoryCache = list;
        try {
          localStorage.setItem(
            OPEN_YOGA_CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), poses: list })
          );
        } catch {
          // quota full — keep in memory
        }
        return list;
      })
      .finally(() => {
        catalogInflight = null;
      });
  }

  try {
    const list = await catalogInflight;
    return { poses: list, source: 'cdn' };
  } catch {
    return { poses: buildOfflineYogaFallback(), source: 'fallback' };
  }
}

export async function loadOpenYogaPoseDoc(
  id: string
): Promise<YogaPoseDoc | null> {
  const cached = poseDocCache.get(id);
  if (cached) return cached;

  const url = resolveYogaPoseUrl(id);
  if (!url) return null;

  const existing = poseDocInflight.get(id);
  if (existing) return existing;

  const promise = fetch(url, {
    signal: AbortSignal.timeout(10000),
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = (await res.json()) as unknown;
      if (!isValidYogaPoseDoc(data)) return null;
      poseDocCache.set(id, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      poseDocInflight.delete(id);
    });

  poseDocInflight.set(id, promise);
  return promise;
}
