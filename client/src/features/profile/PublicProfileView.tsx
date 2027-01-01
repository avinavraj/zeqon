import React, { useEffect, useMemo, useState } from 'react';
import { getRankTitle } from '../../app/providers/ZeqonContext';
import { getPublicProfilePath } from '../../app/routes';
import { GlossBadge, GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';
import { ApiError, profileApi, type PublicProfileResponse } from '../../lib/api';
import { ContributionHeatmap } from './ContributionHeatmap';
import { normalizeSafeUrl } from './ProfileBioLinksEditor';
import { SocialPlatformIcon } from './SocialPlatformIcon';

interface PublicProfileViewProps {
  handle: string;
  onBack: () => void;
  onOpenOwnProfile: () => void;
}

export const PublicProfileView: React.FC<PublicProfileViewProps> = ({
  handle,
  onBack,
  onOpenOwnProfile,
}) => {
  const [profile, setProfile] = useState<PublicProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    setProfile(null);
    setLoading(true);
    setError(null);
    profileApi
      .getByHandle(handle)
      .then((res) => {
        if (!active) return;
        if (res.isCurrentUser) {
          onOpenOwnProfile();
          return;
        }
        setProfile(res);
      })
      .catch((err) => {
        if (!active) return;
        setProfile(null);
        setError(
          err instanceof ApiError ? err.message : 'Could not load profile.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle, onOpenOwnProfile]);

  const showcase = useMemo(() => {
    if (!profile) return [];
    const weight = { Apex: 4, Epic: 3, Rare: 2, Common: 1 };
    return [...profile.unlockedTrophies]
      .sort((a, b) => weight[b.rarity] - weight[a.rarity])
      .slice(0, 6);
  }, [profile]);

  const handleCopyLink = async () => {
    if (!profile || !navigator.clipboard) return;
    try {
      const url = `${window.location.origin}${getPublicProfilePath(profile.handle)}`;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  if (loading) {
    return (
      <div className="min-h-[320px] flex items-center justify-center">
        <div className="zeqon-boot-bar" />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="neu-card rounded-2xl p-8 text-center space-y-4 max-w-md mx-auto mt-8">
        <div className="w-12 h-12 rounded-2xl neu-inset flex items-center justify-center mx-auto text-zeqon-subtle">
          <GlossIcon name="shield-check" size={20} />
        </div>
        <div className="space-y-1">
          <h2 className="font-serif text-xl font-semibold text-zeqon-ink">
            Profile not found
          </h2>
          <p className="text-xs text-zeqon-muted">
            {error || `No user found for @${handle}.`}
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="neu-action px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <GlossIcon name="chevron-left" size={14} />
          Go Back
        </button>
      </div>
    );
  }

  const rank = getRankTitle(profile.totalXp);
  const initials =
    profile.displayName
      .trim()
      .split(/\s+/)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('')
      .slice(0, 2) || 'ZQ';
  const joinedDate = new Date(profile.joinedAt);
  const joinedLabel = Number.isNaN(joinedDate.getTime())
    ? 'Recently'
    : joinedDate.toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
      });

  return (
    <div className="space-y-4">
      <ModuleHeader
        eyebrow="Public Profile"
        title={profile.displayName}
        subtitle={`${profile.handle} • Joined ${joinedLabel}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-ink"
            >
              {copied ? 'Link Copied!' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-muted hover:text-zeqon-ink inline-flex items-center gap-1.5"
            >
              <GlossIcon name="chevron-left" size={14} />
              Back
            </button>
          </div>
        }
      />

      {/* Profile Hero */}
      <div className="neu-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.displayName}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-zeqon-border flex-shrink-0"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl neu-inset flex items-center justify-center text-xl font-bold text-zeqon-ink flex-shrink-0">
                {initials}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-serif font-semibold text-2xl text-zeqon-ink truncate">
                  {profile.displayName}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full neu-inset text-[10.5px] font-semibold text-zeqon-accent tabular-nums">
                  Lvl {rank.level} • {rank.tier}
                </span>
              </div>
              <p className="text-xs text-zeqon-muted">
                {profile.handle}
                {profile.squadName ? ` • ${profile.squadName}` : ''}
              </p>
              <p className="text-[11px] text-zeqon-subtle tabular-nums">
                {profile.monthlyXp.toLocaleString()} XP this month •{' '}
                {profile.habitRatePct}% consistency
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 sm:min-w-[190px]">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-bold text-zeqon-ink">
                {profile.totalXp.toLocaleString()}
              </span>
              <span className="text-xs font-semibold text-zeqon-muted">XP</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full neu-inset text-[11px] font-semibold text-zeqon-warm ml-1">
                <GlossIcon name="sparkles" size={11} />
                {profile.streakDays}d
              </span>
            </div>
            <div className="w-full max-w-[190px] space-y-1">
              <ProgressTrack
                percent={rank.levelProgressPct}
                color="var(--accent-primary)"
                height="sm"
              />
              <p className="text-[10px] text-zeqon-subtle sm:text-right tabular-nums">
                {rank.nextLevelXp.toLocaleString()} XP to Level {rank.level + 1}
              </p>
            </div>
          </div>
        </div>

        {(profile.bio || profile.socialLinks.length > 0) && (
          <div className="pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.06] space-y-2.5">
            {profile.bio && (
              <p className="text-xs leading-relaxed text-zeqon-ink/90 whitespace-pre-line max-w-2xl">
                {profile.bio}
              </p>
            )}
            {profile.socialLinks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {profile.socialLinks.map((link, idx) => {
                  const safeHref = normalizeSafeUrl(link.url);
                  if (!safeHref) return null;
                  return (
                    <a
                      key={`${safeHref}-${idx}`}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="neu-btn rounded-xl px-3 py-1.5 inline-flex items-center gap-2 text-[11px] font-semibold text-zeqon-ink hover:text-zeqon-accent transition-colors"
                    >
                      <SocialPlatformIcon
                        label={link.label}
                        url={safeHref}
                        size={14}
                      />
                      <span>{link.label}</span>
                    </a>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Anonymized Activity Heatmap */}
      <ContributionHeatmap externalActivity={profile.dailyActivity} />

      {/* Public Trophy Showcase */}
      <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            Showcase
          </p>
          <h2 className="font-semibold tracking-tight text-base text-zeqon-ink tabular-nums">
            Unlocked Trophies ({profile.unlockedTrophies.length}/
            {profile.totalTrophyCount})
          </h2>
        </div>

        {showcase.length === 0 ? (
          <p className="text-xs text-zeqon-muted neu-inset rounded-xl p-4 text-center">
            No trophies unlocked yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {showcase.map((def) => (
              <div
                key={def.id}
                className="neu-inset rounded-xl px-3 py-2.5 flex items-center gap-3"
              >
                <GlossBadge
                  name={def.rarity === 'Apex' ? 'crown' : 'medal'}
                  size={24}
                  tone={def.rarity === 'Apex' ? 'warm' : 'primary'}
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-zeqon-ink truncate">
                    {def.title}
                  </p>
                  <p className="text-[10px] text-zeqon-subtle">
                    {def.rarity} • +{def.xpBonus} XP
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
