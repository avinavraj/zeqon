import React, { useEffect, useState } from 'react';
import { FIXED_HABIT_XP, useZeqon } from '../../context/ZeqonContext';
import { DEFAULT_PILLAR_CONFIGS } from '../../data/seedData';
import { storageApi, StorageItem } from '../../lib/api';
import { LifePillar } from '../../types/zeqon';
import { GlossIcon } from '../icons/GlossIcon';
import { ModuleHeader } from '../ui/Primitives';
import { ScenicThemeToggle, TactileToggle } from '../ui/TactileControls';

function readFileBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf('base64,');
      resolve(idx >= 0 ? result.slice(idx + 7) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

async function prepareAvatarUpload(file: File): Promise<{
  filename: string;
  contentType: string;
  dataBase64: string;
}> {
  if (file.type === 'image/gif' && file.size <= 1.8 * 1024 * 1024) {
    return {
      filename: file.name,
      contentType: 'image/gif',
      dataBase64: await readFileBase64(file),
    };
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 320;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - side) / 2);
        const sy = Math.max(0, (img.height - side) / 2);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

        const outType = 'image/webp';
        let dataUrl = canvas.toDataURL(outType, 0.86);
        let finalType = outType;
        if (!dataUrl.startsWith('data:image/webp')) {
          finalType = 'image/jpeg';
          dataUrl = canvas.toDataURL(finalType, 0.88);
        }
        const idx = dataUrl.indexOf('base64,');
        const ext = finalType === 'image/webp' ? 'webp' : 'jpg';
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
        URL.revokeObjectURL(url);
        resolve({
          filename: `${baseName}.${ext}`,
          contentType: finalType,
          dataBase64: idx >= 0 ? dataUrl.slice(idx + 7) : dataUrl,
        });
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err instanceof Error ? err : new Error('Failed to process image'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unsupported or corrupted image file'));
    };
    img.src = url;
  });
}

const PILLAR_SWATCHES = [
  '#2081f9',
  '#f99820',
  '#10b981',
  '#6366f1',
  '#64748b',
  '#e11d48',
];

export const SettingsModule: React.FC = () => {
  const {
    state,
    pillarList,
    updateSettings,
    updatePillarConfig,
    addPillar,
    deletePillar,
    updateHabit,
    moveHabit,
    deleteHabit,
    clearAllData,
    resetProgressKeepHabits,
    resetDemoData,
    authMode,
    authUser,
    squadInfo,
    syncStatus,
    lastSyncedAt,
    logoutAccount,
    joinSquadByCode,
    createSquad,
    leaveSquad,
    syncNow,
    realtimeStatus,
    liveNudgeCount,
    setAvatarUrl,
  } = useZeqon();

  const [confirmWipe, setConfirmWipe] = useState(false);
  const [newPillarName, setNewPillarName] = useState('');
  const [newPillarTag, setNewPillarTag] = useState('');
  const [newPillarColor, setNewPillarColor] = useState('#2081f9');
  const [squadInviteInput, setSquadInviteInput] = useState('');
  const [newSquadNameInput, setNewSquadNameInput] = useState('');
  const [joiningSquad, setJoiningSquad] = useState(false);
  const [creatingSquad, setCreatingSquad] = useState(false);
  const [leavingSquad, setLeavingSquad] = useState(false);
  const [confirmLeaveSquad, setConfirmLeaveSquad] = useState(false);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [storageFiles, setStorageFiles] = useState<StorageItem[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    if (authMode !== 'authenticated') {
      setStorageFiles([]);
      return;
    }
    let active = true;
    storageApi
      .listFiles()
      .then((res) => {
        if (active) setStorageFiles(res.items);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [authMode, authUser?.id]);

  const handleAddPillar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPillarName.trim()) return;
    addPillar({
      label: newPillarName,
      shortLabel: newPillarTag,
      color: newPillarColor,
    });
    setNewPillarName('');
    setNewPillarTag('');
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingMedia(true);
    setStorageError(null);
    try {
      const payload = await prepareAvatarUpload(file);
      const res = await storageApi.uploadAvatar(payload);
      setAvatarUrl(res.url);
      const list = await storageApi.listFiles();
      setStorageFiles(list.items);
    } catch (err) {
      setStorageError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleAvatarRemove = async () => {
    setUploadingMedia(true);
    setStorageError(null);
    try {
      await storageApi.removeAvatar();
      setAvatarUrl(null);
      const list = await storageApi.listFiles();
      setStorageFiles(list.items);
    } catch (err) {
      setStorageError(
        err instanceof Error ? err.message : 'Could not remove photo'
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  const togglePillar = (pillar: LifePillar) => {
    const active = state.settings.activePillars;
    if (active.includes(pillar)) {
      if (active.length <= 2) return;
      updateSettings({
        activePillars: active.filter((p) => p !== pillar),
      });
    } else {
      updateSettings({ activePillars: [...active, pillar] });
    }
  };

  const resetPillarsToDefault = () => {
    updateSettings({
      pillarConfigs: DEFAULT_PILLAR_CONFIGS,
      activePillars: Object.keys(DEFAULT_PILLAR_CONFIGS) as LifePillar[],
    });
  };

  const handleClearAll = () => {
    clearAllData();
    setConfirmWipe(false);
  };

  return (
    <div>
      <ModuleHeader
        eyebrow="System Preferences"
        title="Settings"
        subtitle="Edit your life pillars and colors, modify habits, switch themes, or wipe data to start clean."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left Column: Identity, Pillars & Colors, Habit Editor */}
        <div className="xl:col-span-7 space-y-4">
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
              Profile & Squad Identity
            </h2>

            {authUser && (
              <div className="neu-inset rounded-2xl p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {authUser.avatarUrl ? (
                    <img
                      src={authUser.avatarUrl}
                      alt={authUser.displayName}
                      className="w-12 h-12 rounded-2xl object-cover border border-zeqon-border flex-shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl neu-card flex items-center justify-center text-sm font-bold text-zeqon-ink flex-shrink-0">
                      {(state.settings.displayName || authUser.displayName)
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zeqon-ink">
                      Profile Picture
                    </p>
                    <p className="text-[11px] text-zeqon-muted truncate">
                      Shown in Sidebar, Squad Ladder &amp; Leaderboard
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <label className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer">
                    {uploadingMedia
                      ? 'Uploading...'
                      : authUser.avatarUrl
                        ? 'Change Photo'
                        : 'Upload Photo'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingMedia}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleAvatarUpload(file);
                      }}
                    />
                  </label>
                  {authUser.avatarUrl && (
                    <button
                      type="button"
                      disabled={uploadingMedia}
                      onClick={() => void handleAvatarRemove()}
                      className="neu-btn px-2.5 py-1.5 rounded-xl text-[11px] font-semibold text-red-500 hover:text-red-600 dark:text-red-400 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}

            {storageError && (
              <p className="text-[11px] text-red-500 font-medium">
                {storageError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={state.settings.displayName}
                  onChange={(e) =>
                    updateSettings({ displayName: e.target.value })
                  }
                  className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Handle
                </label>
                <input
                  type="text"
                  value={state.settings.handle}
                  onChange={(e) => updateSettings({ handle: e.target.value })}
                  className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Squad Name (4 Friends)
                </label>
                <input
                  type="text"
                  value={state.settings.squadName}
                  onChange={(e) =>
                    updateSettings({ squadName: e.target.value })
                  }
                  className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle mb-1">
                  Daily XP Target
                </label>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  step={10}
                  value={state.settings.dailyXpTarget}
                  onChange={(e) =>
                    updateSettings({ dailyXpTarget: Number(e.target.value) })
                  }
                  className="w-full neu-inset rounded-xl px-3.5 py-2 text-xs text-zeqon-ink outline-none tabular-nums"
                />
              </div>
            </div>

            {/* Inline Add Custom Pillar */}
            <form
              onSubmit={handleAddPillar}
              className="neu-inset rounded-xl p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5"
            >
              <input
                type="color"
                value={newPillarColor}
                onChange={(e) => setNewPillarColor(e.target.value)}
                title="Pick new pillar color"
                className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer flex-shrink-0"
              />
              <input
                type="text"
                value={newPillarName}
                onChange={(e) => setNewPillarName(e.target.value)}
                placeholder="New pillar name (e.g. Creativity)"
                className="flex-1 min-w-[150px] bg-transparent text-xs text-zeqon-ink outline-none px-1.5"
              />
              <input
                type="text"
                maxLength={5}
                value={newPillarTag}
                onChange={(e) => setNewPillarTag(e.target.value.toUpperCase())}
                placeholder="TAG"
                className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold text-center text-zeqon-muted uppercase outline-none"
              />
              <button
                type="submit"
                className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 flex-shrink-0"
              >
                <GlossIcon name="plus" size={12} />
                Add Pillar
              </button>
            </form>
          </div>

          {/* Customize Pillars & Colors */}
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Customize Pillars & Colors
                </h2>
                <p className="text-xs text-zeqon-muted">
                  Rename pillars, pick their chart/badge color, or toggle visibility.
                </p>
              </div>
              <button
                type="button"
                onClick={resetPillarsToDefault}
                className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink"
              >
                Reset Pillars
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pillarList.map((p) => {
                const enabled = state.settings.activePillars.includes(p.id);

                return (
                  <div
                    key={p.id}
                    className={`rounded-2xl p-3 space-y-2.5 transition-colors duration-100 ${enabled ? 'neu-inset' : 'neu-inset opacity-55'
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          type="color"
                          value={p.color}
                          onChange={(e) =>
                            updatePillarConfig(p.id, { color: e.target.value })
                          }
                          title={`Pick color for ${p.label}`}
                          className="w-6 h-6 rounded-lg border-0 bg-transparent cursor-pointer flex-shrink-0"
                        />
                        <input
                          type="text"
                          value={p.label}
                          onChange={(e) =>
                            updatePillarConfig(p.id, { label: e.target.value })
                          }
                          aria-label={`${p.id} label`}
                          className="w-full bg-transparent text-xs font-semibold text-zeqon-ink outline-none border-b border-transparent focus:border-zeqon-accent"
                        />
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePillar(p.id)}
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${enabled
                            ? 'neu-card text-zeqon-accent'
                            : 'text-zeqon-subtle'
                            }`}
                        >
                          {enabled ? 'Active' : 'Hidden'}
                        </button>
                        {pillarList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => deletePillar(p.id)}
                            className="p-1 rounded-lg text-zeqon-subtle hover:text-zeqon-warm transition-colors"
                            title={`Delete ${p.label} pillar`}
                          >
                            <GlossIcon name="trash" size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        maxLength={5}
                        value={p.shortLabel}
                        onChange={(e) =>
                          updatePillarConfig(p.id, {
                            shortLabel: e.target.value.toUpperCase(),
                          })
                        }
                        aria-label={`${p.id} tag`}
                        className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold tracking-wider text-center text-zeqon-muted outline-none uppercase"
                      />

                      <div className="flex items-center gap-1.5">
                        {PILLAR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() =>
                              updatePillarConfig(p.id, { color: hex })
                            }
                            aria-label={`Set ${p.label} color to ${hex}`}
                            className={`w-4 h-4 rounded-full transition-transform ${p.color.toLowerCase() === hex.toLowerCase()
                              ? 'scale-125 ring-2 ring-white dark:ring-slate-900'
                              : 'opacity-75 hover:opacity-100'
                              }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Inline Add Custom Pillar */}
            <form
              onSubmit={handleAddPillar}
              className="neu-inset rounded-xl p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5"
            >
              <input
                type="color"
                value={newPillarColor}
                onChange={(e) => setNewPillarColor(e.target.value)}
                title="Pick new pillar color"
                className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer flex-shrink-0"
              />
              <input
                type="text"
                value={newPillarName}
                onChange={(e) => setNewPillarName(e.target.value)}
                placeholder="New pillar name (e.g. Creativity)"
                className="flex-1 min-w-[150px] bg-transparent text-xs text-zeqon-ink outline-none px-1.5"
              />
              <input
                type="text"
                maxLength={5}
                value={newPillarTag}
                onChange={(e) => setNewPillarTag(e.target.value.toUpperCase())}
                placeholder="TAG"
                className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold text-center text-zeqon-muted uppercase outline-none"
              />
              <button
                type="submit"
                className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 flex-shrink-0"
              >
                <GlossIcon name="plus" size={12} />
                Add Pillar
              </button>
            </form>
          </div>

          {/* Quick Habit Modifier */}
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Modify Habits ({state.habits.length})
                </h2>
                <p className="text-xs text-zeqon-muted">
                  Quickly rename, reassign pillar, adjust XP, or delete habits.
                </p>
              </div>
            </div>

            {state.habits.length === 0 ? (
              <p className="text-xs text-zeqon-subtle neu-inset rounded-xl p-4 text-center">
                No habits configured yet. Add them in the Habit Tracker sheet.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {state.habits.map((h, idx) => (
                  <div
                    key={h.id}
                    className="neu-inset rounded-xl px-3 py-2 flex flex-wrap sm:flex-nowrap items-center gap-2"
                  >
                    <div className="flex items-center gap-0.5 flex-shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveHabit(h.id, 'up')}
                        className="px-1 py-0.5 rounded text-[11px] font-bold text-zeqon-subtle hover:text-zeqon-ink disabled:opacity-20"
                        title="Move habit up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === state.habits.length - 1}
                        onClick={() => moveHabit(h.id, 'down')}
                        className="px-1 py-0.5 rounded text-[11px] font-bold text-zeqon-subtle hover:text-zeqon-ink disabled:opacity-20"
                        title="Move habit down"
                      >
                        ↓
                      </button>
                    </div>
                    <input
                      type="text"
                      value={h.title}
                      onChange={(e) =>
                        updateHabit(h.id, { title: e.target.value })
                      }
                      className="flex-1 min-w-[140px] bg-transparent text-xs font-medium text-zeqon-ink outline-none"
                    />
                    <select
                      value={h.pillar}
                      onChange={(e) =>
                        updateHabit(h.id, {
                          pillar: e.target.value as LifePillar,
                        })
                      }
                      className="neu-card rounded-lg px-2 py-1 text-[11px] text-zeqon-ink outline-none"
                    >
                      {pillarList.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.shortLabel}
                        </option>
                      ))}
                    </select>
                    <span
                      title="Fixed standardized XP per check"
                      className="neu-card rounded-lg px-2 py-1 text-[10.5px] font-semibold text-zeqon-muted tabular-nums"
                    >
                      +{FIXED_HABIT_XP} XP
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteHabit(h.id)}
                      className="p-1.5 text-zeqon-subtle hover:text-zeqon-warm"
                      title="Delete habit"
                    >
                      <GlossIcon name="trash" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Surface, Data Reset / Clear, Phase 2 */}
        <div className="xl:col-span-5 space-y-4">
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
              Surface & Practice
            </h2>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-zeqon-ink">
                  Neumorphic Surface Mode
                </p>
                <p className="text-[11px] text-zeqon-muted">
                  Switch between Mineral Light & Obsidian Dark
                </p>
              </div>
              <ScenicThemeToggle
                theme={state.settings.theme}
                onChange={(theme) => updateSettings({ theme })}
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/5">
              <div>
                <p className="text-xs font-semibold text-zeqon-ink">
                  Primary Practice
                </p>
                <p className="text-[11px] text-zeqon-muted">
                  Default discipline in Workout Logger
                </p>
              </div>
              <div className="neu-inset rounded-xl p-1 flex gap-1">
                {(['both', 'calisthenics', 'yoga'] as const).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => updateSettings({ primaryPractice: mode })}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${state.settings.primaryPractice === mode
                      ? 'neu-card text-zeqon-accent'
                      : 'text-zeqon-muted'
                      }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-black/5 dark:border-white/5">
              <div>
                <p className="text-xs font-semibold text-zeqon-ink">
                  Compact Sidebar
                </p>
                <p className="text-[11px] text-zeqon-muted">
                  Keep navigation collapsed to icon rail by default.
                </p>
              </div>
              <TactileToggle
                checked={state.settings.compactSidebar}
                onChange={(compactSidebar) => updateSettings({ compactSidebar })}
                label="Toggle compact sidebar"
              />
            </div>

            <div className="flex items-center justify-between gap-4 pt-3 border-t border-black/5 dark:border-white/5">
              <div>
                <p className="text-xs font-semibold text-zeqon-ink">
                  Squad Nudge Alerts
                </p>
                <p className="text-[11px] text-zeqon-muted">
                  Show live accountability nudges from your squad.
                </p>
              </div>
              <TactileToggle
                checked={state.settings.nudgeNotifications}
                onChange={(nudgeNotifications) =>
                  updateSettings({ nudgeNotifications })
                }
                label="Toggle squad nudge alerts"
              />
            </div>

            {/* Inline Add Custom Pillar */}
            <form
              onSubmit={handleAddPillar}
              className="neu-inset rounded-xl p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5"
            >
              <input
                type="color"
                value={newPillarColor}
                onChange={(e) => setNewPillarColor(e.target.value)}
                title="Pick new pillar color"
                className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer flex-shrink-0"
              />
              <input
                type="text"
                value={newPillarName}
                onChange={(e) => setNewPillarName(e.target.value)}
                placeholder="New pillar name (e.g. Creativity)"
                className="flex-1 min-w-[150px] bg-transparent text-xs text-zeqon-ink outline-none px-1.5"
              />
              <input
                type="text"
                maxLength={5}
                value={newPillarTag}
                onChange={(e) => setNewPillarTag(e.target.value.toUpperCase())}
                placeholder="TAG"
                className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold text-center text-zeqon-muted uppercase outline-none"
              />
              <button
                type="submit"
                className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 flex-shrink-0"
              >
                <GlossIcon name="plus" size={12} />
                Add Pillar
              </button>
            </form>
          </div>

          {/* One-Click Clear Data & Demo Baseline */}
          <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
              Workspace Data
            </h2>
            <p className="text-xs text-zeqon-muted leading-relaxed">
              Reset XP, streaks, check-ins, workouts, goals &amp; gaps to 0 while
              keeping your Habit Tracker rows—or wipe everything completely.
            </p>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={resetProgressKeepHabits}
                className="w-full neu-action py-2.5 px-4 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
              >
                <GlossIcon name="refresh" size={14} />
                Reset XP &amp; Activity (Keep Habits)
              </button>

              {!confirmWipe ? (
                <button
                  type="button"
                  onClick={() => setConfirmWipe(true)}
                  className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-red-500 hover:text-red-600 dark:text-red-400 dark:hover:text-red-300 flex items-center justify-center gap-2"
                >
                  <GlossIcon name="trash" size={14} />
                  Clear All Data (Wipe Everything)
                </button>
              ) : (
                <div className="neu-inset rounded-xl p-3 space-y-2.5">
                  <p className="text-[11px] font-medium text-zeqon-ink text-center">
                    Wipe all habits, workouts, goals, benchmarks & reset XP to 0?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmWipe(false)}
                      className="neu-btn py-2 rounded-lg text-xs font-semibold text-zeqon-muted"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="py-2 rounded-lg text-xs font-semibold bg-red-600 text-white"
                    >
                      Yes, Clear All
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={resetDemoData}
                className="w-full neu-btn py-2.5 px-4 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center justify-center gap-2"
              >
                <GlossIcon name="refresh" size={14} />
                Restore Sample Demo Data
              </button>
            </div>

            {/* Inline Add Custom Pillar */}
            <form
              onSubmit={handleAddPillar}
              className="neu-inset rounded-xl p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5"
            >
              <input
                type="color"
                value={newPillarColor}
                onChange={(e) => setNewPillarColor(e.target.value)}
                title="Pick new pillar color"
                className="w-7 h-7 rounded-lg border-0 bg-transparent cursor-pointer flex-shrink-0"
              />
              <input
                type="text"
                value={newPillarName}
                onChange={(e) => setNewPillarName(e.target.value)}
                placeholder="New pillar name (e.g. Creativity)"
                className="flex-1 min-w-[150px] bg-transparent text-xs text-zeqon-ink outline-none px-1.5"
              />
              <input
                type="text"
                maxLength={5}
                value={newPillarTag}
                onChange={(e) => setNewPillarTag(e.target.value.toUpperCase())}
                placeholder="TAG"
                className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold text-center text-zeqon-muted uppercase outline-none"
              />
              <button
                type="submit"
                className="neu-action px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 flex-shrink-0"
              >
                <GlossIcon name="plus" size={12} />
                Add Pillar
              </button>
            </form>
          </div>

          {/* Account & Squad Sync */}
          <div className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <GlossIcon
                  name="database"
                  size={16}
                  className="text-zeqon-accent"
                />
                <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
                  Account &amp; Squad Sync
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-full neu-inset text-[10px] font-bold uppercase text-zeqon-accent">
                {syncStatus === 'saving'
                  ? 'Syncing...'
                  : syncStatus === 'error'
                    ? 'Sync Error'
                    : 'Connected'}
              </span>
            </div>

            {authUser && (
              <div className="space-y-2.5 text-xs">
                <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-zeqon-muted flex items-center gap-2">
                    <GlossIcon
                      name="shield-check"
                      size={14}
                      className="text-zeqon-accent"
                    />
                    Account
                  </span>
                  <span className="font-semibold text-zeqon-ink truncate">
                    {authUser.email} ({authUser.handle})
                  </span>
                </div>

                {squadInfo ? (
                  <div className="neu-inset rounded-xl px-3.5 py-2.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-zeqon-muted block text-[11px]">
                          Active Squad ({squadInfo.name}) • {1 + state.friends.length}/4 members
                        </span>
                        <span className="font-mono font-bold tracking-widest text-sm text-zeqon-ink">
                          {squadInfo.inviteCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(squadInfo.inviteCode);
                            setCopiedCode(true);
                            setTimeout(() => setCopiedCode(false), 1800);
                          }}
                          className="neu-btn px-3 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-ink"
                        >
                          {copiedCode ? 'Copied' : 'Copy Code'}
                        </button>
                        {!confirmLeaveSquad ? (
                          <button
                            type="button"
                            onClick={() => setConfirmLeaveSquad(true)}
                            className="neu-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-warm"
                          >
                            Leave
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={leavingSquad}
                              onClick={async () => {
                                setLeavingSquad(true);
                                setSquadError(null);
                                try {
                                  await leaveSquad();
                                  setConfirmLeaveSquad(false);
                                } catch (err) {
                                  setSquadError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not leave squad'
                                  );
                                } finally {
                                  setLeavingSquad(false);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-red-600 text-white disabled:opacity-60"
                            >
                              {leavingSquad ? '...' : 'Confirm Leave'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmLeaveSquad(false)}
                              className="neu-btn px-2 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-muted"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-zeqon-muted text-[11px]">
                      Squad Status
                    </span>
                    <span className="font-semibold text-zeqon-ink text-[11px]">
                      Solo Mode (join or create a squad below)
                    </span>
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newSquadNameInput.trim()) return;
                    setCreatingSquad(true);
                    setSquadError(null);
                    try {
                      await createSquad(newSquadNameInput.trim());
                      setNewSquadNameInput('');
                    } catch (err) {
                      setSquadError(
                        err instanceof Error
                          ? err.message
                          : 'Could not create squad'
                      );
                    } finally {
                      setCreatingSquad(false);
                    }
                  }}
                  className="flex items-center gap-2 pt-0.5"
                >
                  <input
                    type="text"
                    value={newSquadNameInput}
                    onChange={(e) => setNewSquadNameInput(e.target.value)}
                    maxLength={50}
                    placeholder="Create a new squad (e.g. Morning Vanguard)..."
                    className="flex-1 neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
                  />
                  <button
                    type="submit"
                    disabled={creatingSquad || !newSquadNameInput.trim()}
                    className="neu-action px-3.5 py-2 rounded-xl text-[11px] font-semibold disabled:opacity-60"
                  >
                    {creatingSquad ? 'Creating...' : 'Create'}
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!squadInviteInput.trim()) return;
                    setJoiningSquad(true);
                    setSquadError(null);
                    try {
                      await joinSquadByCode(squadInviteInput.trim().toUpperCase());
                      setSquadInviteInput('');
                    } catch (err) {
                      setSquadError(
                        err instanceof Error
                          ? err.message
                          : 'Could not join squad'
                      );
                    } finally {
                      setJoiningSquad(false);
                    }
                  }}
                  className="flex items-center gap-2 pt-0.5"
                >
                  <input
                    type="text"
                    value={squadInviteInput}
                    onChange={(e) =>
                      setSquadInviteInput(e.target.value.toUpperCase())
                    }
                    placeholder="Join another squad via invite code..."
                    className="flex-1 neu-inset rounded-xl px-3 py-2 text-xs text-zeqon-ink uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-zeqon-subtle outline-none"
                  />
                  <button
                    type="submit"
                    disabled={joiningSquad || !squadInviteInput.trim()}
                    className="neu-btn px-3.5 py-2 rounded-xl text-[11px] font-semibold text-zeqon-ink disabled:opacity-60"
                  >
                    {joiningSquad ? 'Joining...' : 'Join'}
                  </button>
                </form>

                {squadError && (
                  <p className="text-[11px] font-medium text-red-500">
                    {squadError}
                  </p>
                )}

                {/* Realtime Live Status */}
                <div className="neu-inset rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-zeqon-muted flex items-center gap-2">
                    <GlossIcon
                      name="activity"
                      size={14}
                      className={
                        realtimeStatus === 'live'
                          ? 'text-zeqon-accent'
                          : 'text-zeqon-muted'
                      }
                    />
                    Live Sync
                  </span>
                  <span className="font-semibold text-zeqon-ink">
                    {realtimeStatus === 'live'
                      ? `Live (${liveNudgeCount} nudges)`
                      : realtimeStatus === 'connecting'
                        ? 'Connecting...'
                        : realtimeStatus === 'error'
                          ? 'Disconnected'
                          : 'Idle'}
                  </span>
                </div>

                {/* Avatar & Media Uploads */}
                <div className="neu-inset rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {authUser.avatarUrl ? (
                        <img
                          src={authUser.avatarUrl}
                          alt={authUser.displayName}
                          className="w-8 h-8 rounded-xl object-cover border border-zeqon-border flex-shrink-0"
                        />
                      ) : (
                        <div className="w-8 h-8 rounded-xl neu-card flex items-center justify-center text-[11px] font-bold text-zeqon-ink flex-shrink-0">
                          {authUser.displayName.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-zeqon-ink truncate">
                          Profile Avatar &amp; Media
                        </p>
                        <p className="text-[10px] text-zeqon-subtle">
                          Private media vault
                        </p>
                      </div>
                    </div>

                    <label className="neu-btn px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-zeqon-ink cursor-pointer flex-shrink-0">
                      {uploadingMedia ? 'Uploading...' : 'Set Avatar'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        disabled={uploadingMedia}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleAvatarUpload(file);
                        }}
                      />
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-zeqon-border/50">
                    <span className="text-[10px] text-zeqon-subtle">
                      {storageFiles.length} stored object
                      {storageFiles.length === 1 ? '' : 's'}
                    </span>
                    <label className="text-[11px] font-semibold text-zeqon-accent cursor-pointer hover:underline">
                      + Upload attachment
                      <input
                        type="file"
                        disabled={uploadingMedia}
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (!file) return;
                          setUploadingMedia(true);
                          setStorageError(null);
                          try {
                            const dataBase64 = await readFileBase64(file);
                            const res = await storageApi.uploadFile({
                              filename: file.name,
                              contentType:
                                file.type || 'application/octet-stream',
                              dataBase64,
                              kind: 'attachment',
                            });
                            setStorageFiles((prev) => [res.item, ...prev]);
                          } catch (err) {
                            setStorageError(
                              err instanceof Error
                                ? err.message
                                : 'Upload failed'
                            );
                          } finally {
                            setUploadingMedia(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {storageError && (
                    <p className="text-[11px] text-red-500 font-medium">
                      {storageError}
                    </p>
                  )}

                  {storageFiles.length > 0 && (
                    <div className="space-y-1.5 max-h-36 overflow-y-auto pr-0.5">
                      {storageFiles.slice(0, 5).map((item) => (
                        <div
                          key={item.id}
                          className="neu-card rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="truncate font-medium text-zeqon-ink hover:text-zeqon-accent"
                          >
                            {item.filename}
                          </a>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await storageApi.deleteFile(item.id);
                                setStorageFiles((prev) =>
                                  prev.filter((f) => f.id !== item.id)
                                );
                              } catch {
                                setStorageError('Failed to delete file');
                              }
                            }}
                            className="text-zeqon-subtle hover:text-red-500 flex-shrink-0"
                            title="Delete object"
                          >
                            <GlossIcon name="trash" size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-zeqon-subtle">
                    {lastSyncedAt
                      ? `Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
                      : 'Auto-sync active on changes'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => syncNow()}
                      className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink flex items-center gap-1.5"
                    >
                      <GlossIcon name="refresh" size={12} />
                      Sync Now
                    </button>
                    <button
                      type="button"
                      onClick={logoutAccount}
                      className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-warm flex items-center gap-1.5"
                    >
                      <GlossIcon name="lock" size={12} />
                      Sign Out
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
