import React, { useState } from 'react';
import { useZeqon } from '../../app/providers/ZeqonContext';
import { GlossIcon } from '../../components/icons/GlossIcon';
import { DEFAULT_PILLAR_CONFIGS } from '../../lib/seedData';
import type { LifePillar } from '../../types/zeqon';

const PILLAR_SWATCHES = [
  '#6de8e3',
  '#d48938',
  '#4e9a81',
  '#7a8599',
  '#64707d',
  '#c45d6c',
];

export const PillarManagerCard: React.FC = () => {
  const {
    state,
    pillarList,
    updateSettings,
    updatePillarConfig,
    addPillar,
    deletePillar,
  } = useZeqon();

  const [newPillarName, setNewPillarName] = useState('');
  const [newPillarTag, setNewPillarTag] = useState('');
  const [newPillarColor, setNewPillarColor] = useState('#6de8e3');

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

  return (
    <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink">
            Customize Pillars &amp; Colors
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
              className={`rounded-2xl p-3 space-y-2.5 transition-colors duration-100 ${
                enabled ? 'neu-inset' : 'neu-inset opacity-55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <label
                    htmlFor={`pillar-color-${p.id}`}
                    title={`Pick color for ${p.label}`}
                    className="relative w-6 h-6 rounded-lg overflow-hidden cursor-pointer flex-shrink-0 block"
                    style={{ backgroundColor: p.color }}
                  >
                    <input
                      id={`pillar-color-${p.id}`}
                      name={`pillarColor-${p.id}`}
                      type="color"
                      value={p.color}
                      aria-label={`Pick color for ${p.label}`}
                      onChange={(e) =>
                        updatePillarConfig(p.id, { color: e.target.value })
                      }
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </label>
                  <input
                    id={`pillar-label-${p.id}`}
                    name={`pillarLabel-${p.id}`}
                    type="text"
                    maxLength={40}
                    defaultValue={p.label}
                    key={`label-${p.id}-${p.label}`}
                    onBlur={(e) => {
                      const clean = e.target.value.trim().slice(0, 40);
                      if (clean && clean !== p.label) {
                        updatePillarConfig(p.id, { label: clean });
                      } else {
                        e.target.value = p.label;
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    aria-label={`${p.id} label`}
                    className="w-full bg-transparent text-xs font-semibold text-zeqon-ink outline-none border-b border-transparent focus:border-zeqon-accent"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => togglePillar(p.id)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                      enabled ? 'neu-card text-zeqon-accent' : 'text-zeqon-subtle'
                    }`}
                  >
                    {enabled ? 'Active' : 'Hidden'}
                  </button>
                  {pillarList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deletePillar(p.id)}
                      aria-label={`Delete ${p.label} pillar`}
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
                  id={`pillar-tag-${p.id}`}
                  name={`pillarTag-${p.id}`}
                  type="text"
                  maxLength={8}
                  defaultValue={p.shortLabel}
                  key={`tag-${p.id}-${p.shortLabel}`}
                  onBlur={(e) => {
                    const clean = e.target.value.trim().toUpperCase().slice(0, 8);
                    if (clean && clean !== p.shortLabel) {
                      updatePillarConfig(p.id, { shortLabel: clean });
                    } else {
                      e.target.value = p.shortLabel;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  aria-label={`${p.id} tag`}
                  className="w-16 neu-card rounded-lg px-2 py-1 text-[10px] font-bold tracking-wider text-center text-zeqon-muted outline-none uppercase"
                />

                <div className="flex items-center gap-1.5">
                  {PILLAR_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updatePillarConfig(p.id, { color: hex })}
                      aria-label={`Set ${p.label} color to ${hex}`}
                      className={`w-4 h-4 rounded-full transition-transform ${
                        p.color.toLowerCase() === hex.toLowerCase()
                          ? 'scale-125'
                          : 'opacity-70 hover:opacity-100'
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

      <form
        onSubmit={handleAddPillar}
        className="neu-inset rounded-xl p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2 pt-2.5"
      >
        <label
          htmlFor="new-pillar-color"
          title="Pick new pillar color"
          className="relative w-7 h-7 rounded-lg overflow-hidden cursor-pointer flex-shrink-0 block"
          style={{ backgroundColor: newPillarColor }}
        >
          <input
            id="new-pillar-color"
            name="newPillarColor"
            type="color"
            value={newPillarColor}
            aria-label="Pick new pillar color"
            onChange={(e) => setNewPillarColor(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>
        <input
          id="new-pillar-name"
          name="newPillarName"
          type="text"
          maxLength={40}
          aria-label="New pillar name"
          value={newPillarName}
          onChange={(e) => setNewPillarName(e.target.value)}
          placeholder="New pillar name (e.g. Creativity)"
          className="flex-1 min-w-[150px] bg-transparent text-xs text-zeqon-ink outline-none px-1.5"
        />
        <input
          id="new-pillar-tag"
          name="newPillarTag"
          type="text"
          maxLength={8}
          aria-label="New pillar short tag"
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
  );
};
