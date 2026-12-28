import React, { useState } from 'react';
import { GlossIcon } from '../../components/icons/GlossIcon';
import type { SocialLink } from '../../types/zeqon';

export const BIO_MAX_LENGTH = 400;
export const MAX_SOCIAL_LINKS = 6;

const QUICK_PRESETS = [
  { label: 'Instagram', placeholder: 'instagram.com/username' },
  { label: 'X', placeholder: 'x.com/username' },
  { label: 'YouTube', placeholder: 'youtube.com/@handle' },
  { label: 'GitHub', placeholder: 'github.com/username' },
  { label: 'LinkedIn', placeholder: 'linkedin.com/in/username' },
  { label: 'Website', placeholder: 'yourdomain.com' },
];

export function normalizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getPlatformGlyph(label: string, url: string): string {
  const key = `${label} ${url}`.toLowerCase();
  if (key.includes('instagram')) return 'IG';
  if (key.includes('twitter') || key.includes('x.com') || label.trim().toLowerCase() === 'x') return '𝕏';
  if (key.includes('youtube') || key.includes('youtu.be')) return 'YT';
  if (key.includes('github')) return 'GH';
  if (key.includes('linkedin')) return 'in';
  if (key.includes('discord')) return 'DC';
  if (key.includes('tiktok')) return 'TT';
  if (key.includes('reddit')) return 'RD';
  if (key.includes('spotify')) return 'SP';
  return '↗';
}

interface ProfileBioLinksEditorProps {
  initialBio: string;
  initialLinks: SocialLink[];
  onSave: (bio: string, links: SocialLink[]) => void;
  onClose: () => void;
}

export const ProfileBioLinksEditor: React.FC<ProfileBioLinksEditorProps> = ({
  initialBio,
  initialLinks,
  onSave,
  onClose,
}) => {
  const [bio, setBio] = useState(initialBio);
  const [links, setLinks] = useState<SocialLink[]>(initialLinks);
  const [newLabel, setNewLabel] = useState('Instagram');
  const [newUrl, setNewUrl] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);

  const handleAddLink = () => {
    setUrlError(null);
    if (links.length >= MAX_SOCIAL_LINKS) {
      setUrlError(`Maximum ${MAX_SOCIAL_LINKS} links allowed.`);
      return;
    }
    const cleanLabel = newLabel.trim().slice(0, 24);
    if (!cleanLabel) {
      setUrlError('Enter a label for this link.');
      return;
    }
    const normalized = normalizeSafeUrl(newUrl);
    if (!normalized) {
      setUrlError('Enter a valid URL (e.g. instagram.com/username).');
      return;
    }
    setLinks((prev) => [...prev, { label: cleanLabel, url: normalized }]);
    setNewUrl('');
  };

  const handleRemoveLink = (idx: number) => {
    setLinks((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let finalLinks = links;
    // If user typed a URL and hit Save without clicking "+ Add", include it cleanly if valid
    if (newUrl.trim() && links.length < MAX_SOCIAL_LINKS) {
      const normalized = normalizeSafeUrl(newUrl);
      if (!normalized) {
        setUrlError('Fix or clear the pending link URL before saving.');
        return;
      }
      finalLinks = [
        ...links,
        { label: (newLabel.trim() || 'Link').slice(0, 24), url: normalized },
      ];
    }
    onSave(bio.trim().slice(0, BIO_MAX_LENGTH), finalLinks);
    onClose();
  };

  const remaining = BIO_MAX_LENGTH - bio.length;

  return (
    <form
      onSubmit={handleSubmit}
      className="pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-4"
    >
      {/* Bio */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label
            htmlFor="profile-bio-input"
            className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle"
          >
            About / Bio
          </label>
          <span
            className={`text-[10.5px] font-medium tabular-nums ${
              remaining < 40 ? 'text-zeqon-warm' : 'text-zeqon-subtle'
            }`}
          >
            {bio.length} / {BIO_MAX_LENGTH}
          </span>
        </div>
        <textarea
          id="profile-bio-input"
          rows={3}
          maxLength={BIO_MAX_LENGTH}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell your squad what you're building, training for, or focused on..."
          className="w-full neu-inset rounded-xl px-3.5 py-2.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none resize-none leading-relaxed"
        />
      </div>

      {/* Quick Links */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Quick Links ({links.length}/{MAX_SOCIAL_LINKS})
          </span>
          <div className="hidden sm:flex flex-wrap gap-1">
            {QUICK_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setNewLabel(p.label);
                  setUrlError(null);
                }}
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold transition-colors ${
                  newLabel === p.label
                    ? 'neu-card text-zeqon-accent'
                    : 'text-zeqon-subtle hover:text-zeqon-ink'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {links.map((link, idx) => (
              <span
                key={`${link.url}-${idx}`}
                className="neu-inset rounded-xl pl-2.5 pr-1.5 py-1 inline-flex items-center gap-2 text-[11px]"
              >
                <span className="font-bold text-zeqon-accent text-[10px]">
                  {getPlatformGlyph(link.label, link.url)}
                </span>
                <span className="font-semibold text-zeqon-ink">{link.label}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveLink(idx)}
                  aria-label={`Remove ${link.label}`}
                  className="p-0.5 rounded text-zeqon-subtle hover:text-red-500"
                >
                  <GlossIcon name="close" size={11} />
                </button>
              </span>
            ))}
          </div>
        )}

        {links.length < MAX_SOCIAL_LINKS && (
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              maxLength={24}
              placeholder="Label (e.g. X)"
              className="w-28 neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink outline-none"
            />
            <input
              type="text"
              value={newUrl}
              onChange={(e) => {
                setNewUrl(e.target.value);
                if (urlError) setUrlError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddLink();
                }
              }}
              maxLength={300}
              placeholder={
                QUICK_PRESETS.find((p) => p.label === newLabel)?.placeholder ||
                'https://...'
              }
              className="flex-1 min-w-[180px] neu-inset rounded-xl px-3 py-1.5 text-xs text-zeqon-ink placeholder:text-zeqon-subtle outline-none"
            />
            <button
              type="button"
              onClick={handleAddLink}
              className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-ink flex-shrink-0"
            >
              + Add
            </button>
          </div>
        )}

        {urlError && (
          <p className="text-[11px] font-medium text-red-500">{urlError}</p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="neu-btn px-3.5 py-1.5 rounded-xl text-xs font-semibold text-zeqon-muted"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="neu-action px-4 py-1.5 rounded-xl text-xs font-semibold"
        >
          Save Profile
        </button>
      </div>
    </form>
  );
};
