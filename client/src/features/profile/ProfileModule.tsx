import React, { useEffect, useMemo, useState } from 'react';
import { getRankTitle, useZeqon } from '../../app/providers/ZeqonContext';
import { getPublicProfilePath } from '../../app/routes';
import { GlossBadge, GlossIcon } from '../../components/icons/GlossIcon';
import { ModuleHeader, ProgressTrack } from '../../components/ui/Primitives';
import type { ModuleId } from '../../types/zeqon';
import { ContributionHeatmap } from './ContributionHeatmap';
import { MonthlyRecapCard } from './MonthlyRecapCard';
import {
  normalizeSafeUrl,
  ProfileBioLinksEditor,
} from './ProfileBioLinksEditor';
import { SocialPlatformIcon } from './SocialPlatformIcon';

interface ProfileModuleProps {
  onNavigate: (id: ModuleId) => void;
}

export const ProfileModule: React.FC<ProfileModuleProps> = ({ onNavigate }) => {
  const {
    state,
    authUser,
    squadInfo,
    userTotalXp,
    userStreak,
    achievementStatuses,
    currentUserRank,
    updateSettings,
    logoutAccount,
  } = useZeqon();

  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [editingBio, setEditingBio] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyProfileLink = async () => {
    const myHandle = state.settings.handle || authUser?.handle;
    if (!myHandle || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${getPublicProfilePath(myHandle)}`
      );
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // clipboard blocked
    }
  };

  const bio = state.settings.bio ?? '';
  const socialLinks = (state.settings.socialLinks ?? []).filter((l) =>
    Boolean(normalizeSafeUrl(l.url))
  );

  useEffect(() => {
    if (!confirmSignOut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmSignOut(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmSignOut]);

  const rank = getRankTitle(userTotalXp);
  const displayName = state.settings.displayName || authUser?.displayName || 'User';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2) || 'ZQ';

  const { unlocked, showcase } = useMemo(() => {
    const list = achievementStatuses.filter((a) => a.unlocked);
    const weight = { Apex: 4, Epic: 3, Rare: 2, Common: 1 };
    const sorted = [...list].sort(
      (a, b) => weight[b.def.rarity] - weight[a.def.rarity]
    );
    return { unlocked: list, showcase: sorted.slice(0, 6) };
  }, [achievementStatuses]);

  return (
    <div className="space-y-4">
      <ModuleHeader
        eyebrow="Identity & History"
        title="Profile"
        subtitle="Your consistency heatmap, trophies, rank progression, and account controls."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyProfileLink}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-ink"
            >
              {copiedLink ? 'Link Copied!' : 'Share Link'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-ink flex items-center gap-1.5"
            >
              <GlossIcon name="settings" size={14} />
              Settings
            </button>
            <button
              type="button"
              onClick={() => setConfirmSignOut(true)}
              className="neu-btn px-3.5 py-2 rounded-xl text-xs font-semibold text-zeqon-warm flex items-center gap-1.5"
            >
              <GlossIcon name="lock" size={14} />
              Sign Out
            </button>
          </div>
        }
      />

      {/* Profile Hero Card */}
      <div className="neu-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            {authUser?.avatarUrl ? (
              <img
                src={authUser.avatarUrl}
                alt={displayName}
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
                  {displayName}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full neu-inset text-[10.5px] font-semibold text-zeqon-accent tabular-nums">
                  Lvl {rank.level} • {rank.tier}
                </span>
              </div>
              <p className="text-xs text-zeqon-muted truncate">
                {state.settings.handle || authUser?.handle}
                {authUser?.email ? ` • ${authUser.email}` : ''}
              </p>
              <p className="text-[11px] text-zeqon-subtle">
                {squadInfo
                  ? `Squad: ${squadInfo.name} • Rank #${currentUserRank}`
                  : 'Solo Mode'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-col items-start sm:items-end gap-2 sm:min-w-[190px]">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-bold text-zeqon-ink">
                {userTotalXp.toLocaleString()}
              </span>
              <span className="text-xs font-semibold text-zeqon-muted">XP</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full neu-inset text-[11px] font-semibold text-zeqon-warm ml-1">
                <GlossIcon name="sparkles" size={11} />
                {userStreak}d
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

        {/* Bio & Quick Links */}
        {!editingBio ? (
          <div className="pt-4 mt-4 border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-2.5 min-w-0 flex-1">
              {bio ? (
                <p className="text-xs leading-relaxed text-zeqon-ink/90 whitespace-pre-line max-w-2xl">
                  {bio}
                </p>
              ) : (
                <p className="text-xs text-zeqon-subtle italic">
                  No bio yet — share what you&apos;re working toward.
                </p>
              )}

              {socialLinks.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {socialLinks.map((link, idx) => {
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

            <button
              type="button"
              onClick={() => setEditingBio(true)}
              className="neu-btn px-3 py-1.5 rounded-xl text-[11px] font-semibold text-zeqon-muted hover:text-zeqon-ink flex items-center gap-1.5 flex-shrink-0 self-start"
            >
              <GlossIcon name="sliders" size={12} />
              {bio || socialLinks.length > 0 ? 'Edit Bio & Links' : 'Add Bio & Links'}
            </button>
          </div>
        ) : (
          <ProfileBioLinksEditor
            initialBio={bio}
            initialLinks={socialLinks}
            onSave={(nextBio, nextLinks) =>
              updateSettings({ bio: nextBio, socialLinks: nextLinks })
            }
            onClose={() => setEditingBio(false)}
          />
        )}
      </div>

      {/* Zeqon Contribution Heatmap */}
      <ContributionHeatmap />

      {/* Shareable Monthly Recap Card */}
      <MonthlyRecapCard />

      {/* Trophy Showcase */}
      <div className="neu-card rounded-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-zeqon-subtle">
              Showcase
            </p>
            <h2 className="font-semibold tracking-tight text-base text-zeqon-ink tabular-nums">
              Unlocked Trophies ({unlocked.length}/{achievementStatuses.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('achievements')}
            className="text-xs font-semibold text-zeqon-muted hover:text-zeqon-accent"
          >
            View All →
          </button>
        </div>

        {showcase.length === 0 ? (
          <p className="text-xs text-zeqon-muted neu-inset rounded-xl p-4 text-center">
            No trophies unlocked yet. Complete your first habit today to light up
            your showcase.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {showcase.map(({ def }) => (
              <button
                key={def.id}
                type="button"
                onClick={() => onNavigate('achievements')}
                className="neu-inset rounded-xl px-3 py-2.5 flex items-center gap-3 text-left hover:opacity-95 transition-opacity"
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
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sign Out Confirmation Modal */}
      {confirmSignOut && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-signout-title"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setConfirmSignOut(false)}
          />
          <div className="relative z-10 w-full max-w-sm neu-card rounded-3xl p-6 space-y-4 animate-enter">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl neu-inset flex items-center justify-center text-zeqon-warm flex-shrink-0">
                <GlossIcon name="lock" size={18} />
              </div>
              <div>
                <h2
                  id="profile-signout-title"
                  className="font-semibold tracking-tight text-base text-zeqon-ink"
                >
                  Sign out of Zeqon?
                </h2>
                <p className="text-xs text-zeqon-muted mt-1 leading-relaxed">
                  You&apos;ll need to enter your email and password to sign back in.
                  Your synced progress and habits remain safely saved.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmSignOut(false)}
                className="neu-btn py-2.5 rounded-xl text-xs font-semibold text-zeqon-ink"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmSignOut(false);
                  logoutAccount();
                }}
                className="py-2.5 rounded-xl text-xs font-semibold bg-red-600 hover:bg-red-500 text-white transition-colors"
              >
                Yes, Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
