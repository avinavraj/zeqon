import {
  FOCUS_YOUTUBE_KEY,
  FOCUS_YT_PRESETS_KEY,
} from '../../lib/storageKeys';

export type AmbientMode = 'off' | 'brown' | 'rain';
export type FocusMode = 'pomodoro' | 'deep' | 'custom';

export const YT_STORAGE_KEY = FOCUS_YOUTUBE_KEY;
export const YT_PRESETS_KEY = FOCUS_YT_PRESETS_KEY;

export interface SavedYtPreset {
  id: string;
  label: string;
  url: string;
}

export interface ParsedYouTube {
  embedUrl: string;
  label: string;
}

/**
 * Safely parse YouTube / YouTube Music song, short, or playlist URLs into a
 * privacy-enhanced youtube-nocookie embed URL. Rejects arbitrary origins.
 */
export function parseYouTubeUrl(raw: string): ParsedYouTube | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const listId = url.searchParams.get('list');
  const safeList = listId && /^[A-Za-z0-9_-]{8,80}$/.test(listId) ? listId : null;

  let videoId: string | null = null;
  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0] ?? '';
    if (/^[A-Za-z0-9_-]{11}$/.test(seg)) videoId = seg;
  } else if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const v = url.searchParams.get('v');
    if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
      videoId = v;
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') &&
        /^[A-Za-z0-9_-]{11}$/.test(parts[1])
      ) {
        videoId = parts[1];
      }
    }
  } else {
    return null;
  }

  if (videoId && safeList) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?list=${safeList}&rel=0&modestbranding=1`,
      label: 'YouTube Track + Playlist',
    };
  }
  if (videoId) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`,
      label: 'YouTube Track',
    };
  }
  if (safeList) {
    return {
      embedUrl: `https://www.youtube-nocookie.com/embed/videoseries?list=${safeList}&rel=0&modestbranding=1`,
      label: 'YouTube Playlist',
    };
  }
  return null;
}

export function readYtPresets(): SavedYtPreset[] {
  try {
    const raw = localStorage.getItem(YT_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed.filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            typeof p.label === 'string' &&
            typeof p.url === 'string' &&
            Boolean(parseYouTubeUrl(p.url))
        ) as SavedYtPreset[])
      : [];
  } catch {
    return [];
  }
}

export function writeYtPresets(list: SavedYtPreset[]) {
  try {
    localStorage.setItem(YT_PRESETS_KEY, JSON.stringify(list.slice(0, 4)));
  } catch {
    // ignore quota
  }
}

export interface AmbientAudioHandle {
  source: AudioBufferSourceNode;
  filter: BiquadFilterNode;
  gain: GainNode;
}

export function startAmbientAudio(
  ctx: AudioContext,
  mode: AmbientMode,
  volume: number
): AmbientAudioHandle | null {
  if (mode === 'off') return null;
  const sampleRate = ctx.sampleRate;
  const bufferSize = sampleRate * 2;
  const buffer = ctx.createBuffer(1, bufferSize, sampleRate);
  const data = buffer.getChannelData(0);

  if (mode === 'brown') {
    let lastOut = 0.0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.0;
    }
  } else {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 1.4;
    }
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = mode === 'brown' ? 420 : 1200;

  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(0.25, volume * 0.16));

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  return { source, filter, gain };
}

let sharedFocusAudioCtx: AudioContext | null = null;

export function getFocusAudioCtx(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedFocusAudioCtx || sharedFocusAudioCtx.state === 'closed') {
      sharedFocusAudioCtx = new AudioCtx();
    }
    return sharedFocusAudioCtx;
  } catch {
    return null;
  }
}

export function playCompleteChime(sessionTitle: string) {
  try {
    const ctx = getFocusAudioCtx();
    if (ctx) {
      void ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(659.25, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    }
  } catch {
    // ignore audio block
  }
  try {
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      new Notification('Focus Session Complete', {
        body: sessionTitle || 'Nice work — take a short break.',
      });
    }
  } catch {
    // ignore notification errors
  }
}
