import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { GlossIcon } from '../components/icons/GlossIcon';
import { ZeqonLogo } from '../components/icons/ZeqonLogo';
import { CommandPalette } from '../components/layout/CommandPalette';
import { Sidebar } from '../components/layout/Sidebar';
import { NeonRealtimeSync } from '../components/realtime/NeonRealtimeSync';
import { ErrorPage } from '../components/ui/ErrorPage';
import { AuthPage } from '../features/auth';
import { DashboardModule } from '../features/dashboard';
import { FocusDock } from '../features/focus/FocusDock';
import { LegalPage } from '../features/legal';
import type { ModuleId } from '../types/zeqon';
import { ModuleErrorBoundary } from './ModuleErrorBoundary';
import { ZeqonProvider, useZeqonData, useZeqonStatus } from './providers/ZeqonContext';
import {
  getLegalPage,
  getModuleFromPath,
  getPublicProfileHandle,
  getRouteErrorCode,
  MODULE_PATHS,
  navigateSpa,
} from './routes';

const TodosModule = lazy(() =>
  import('../features/todos').then((m) => ({ default: m.TodosModule }))
);
const HabitsModule = lazy(() =>
  import('../features/habits').then((m) => ({ default: m.HabitsModule }))
);
const WorkoutsModule = lazy(() =>
  import('../features/workouts').then((m) => ({ default: m.WorkoutsModule }))
);
const GoalsModule = lazy(() =>
  import('../features/goals').then((m) => ({ default: m.GoalsModule }))
);
const GapsModule = lazy(() =>
  import('../features/gaps').then((m) => ({ default: m.GapsModule }))
);
const LeaderboardModule = lazy(() =>
  import('../features/leaderboard').then((m) => ({
    default: m.LeaderboardModule,
  }))
);
const AchievementsModule = lazy(() =>
  import('../features/achievements').then((m) => ({
    default: m.AchievementsModule,
  }))
);
const ProfileModule = lazy(() =>
  import('../features/profile').then((m) => ({
    default: m.ProfileModule,
  }))
);
const PublicProfileView = lazy(() =>
  import('../features/profile').then((m) => ({
    default: m.PublicProfileView,
  }))
);
const SettingsModule = lazy(() =>
  import('../features/settings').then((m) => ({
    default: m.SettingsModule,
  }))
);

const ToastBanner: React.FC = () => {
  const { toastMessage, dismissToast } = useZeqonStatus();
  if (!toastMessage) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 liquid-glass-strong rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm animate-enter"
    >
      <span className="w-7 h-7 rounded-xl neu-inset text-zeqon-accent flex items-center justify-center flex-shrink-0">
        <GlossIcon name="sparkles" size={16} />
      </span>
      <p className="text-xs font-semibold text-zeqon-ink">{toastMessage}</p>
      <button
        onClick={dismissToast}
        className="text-zeqon-subtle hover:text-zeqon-ink"
        aria-label="Dismiss notification"
      >
        <GlossIcon name="close" size={14} />
      </button>
    </div>
  );
};

const ZeqonShell: React.FC<{ pathname: string }> = ({ pathname }) => {
  const activeModule = getModuleFromPath(pathname);
  const publicProfileHandle = getPublicProfileHandle(pathname);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine === false : false
  );

  useEffect(() => {
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const navigateTo = useCallback((mod: ModuleId) => {
    navigateSpa(MODULE_PATHS[mod]);
  }, []);

  const handleClosePalette = useCallback(() => setPaletteOpen(false), []);
  const handleOpenPalette = useCallback(() => setPaletteOpen(true), []);
  const handleOpenOwnProfile = useCallback(() => navigateSpa('/profile'), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (
        (e.metaKey || e.ctrlKey) &&
        !e.altKey &&
        !e.shiftKey &&
        e.key.toLowerCase() === 'k'
      ) {
        // Don't open CommandPalette invisibly behind fullscreen workout/yoga/library modals
        const openModals = document.querySelectorAll('[aria-modal="true"]:not([data-command-palette="true"])');
        if (openModals.length > 0) return;
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const renderModule = () => {
    if (publicProfileHandle) {
      return (
        <PublicProfileView
          handle={publicProfileHandle}
          onBack={() => {
            if (window.history.length > 1) window.history.back();
            else navigateSpa('/leaderboard');
          }}
          onOpenOwnProfile={handleOpenOwnProfile}
        />
      );
    }
    switch (activeModule) {
      case 'dashboard':
        return <DashboardModule onNavigate={navigateTo} />;
      case 'todos':
        return <TodosModule />;
      case 'habits':
        return <HabitsModule />;
      case 'workouts':
        return <WorkoutsModule />;
      case 'goals':
        return <GoalsModule />;
      case 'gaps':
        return <GapsModule onNavigate={navigateTo} />;
      case 'leaderboard':
        return <LeaderboardModule />;
      case 'achievements':
        return <AchievementsModule />;
      case 'profile':
        return <ProfileModule onNavigate={navigateTo} />;
      case 'settings':
        return <SettingsModule />;
    }
  };

  return (
    <div className="min-h-[100dvh] flex bg-zeqon-base text-zeqon-ink relative">
      <Sidebar
        activeModule={activeModule}
        onSelect={navigateTo}
        onOpenPalette={handleOpenPalette}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col overflow-x-clip">
        <header className="lg:hidden sticky top-0 z-30 px-4 py-3 flex items-center justify-between liquid-glass-strong [transform:translateZ(0)]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="w-9 h-9 rounded-xl neu-btn flex items-center justify-center text-zeqon-ink"
              aria-label="Open navigation"
            >
              <GlossIcon name="menu" size={16} />
            </button>
            <ZeqonLogo size={22} className="text-zeqon-ink" />
            <span className="font-serif font-semibold text-xl text-zeqon-ink">Zeqon</span>
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-zeqon-subtle">
            {publicProfileHandle ? 'profile' : activeModule}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1220px] w-full mx-auto">
          <ModuleErrorBoundary resetKey={publicProfileHandle ? `u-${publicProfileHandle}` : activeModule}>
            <Suspense
              fallback={
                <div className="min-h-[320px] flex items-center justify-center">
                  <div className="zeqon-boot-bar" />
                </div>
              }
            >
              <div
                key={publicProfileHandle ? `u-${publicProfileHandle}` : activeModule}
                className="animate-enter"
              >
                {renderModule()}
              </div>
            </Suspense>
          </ModuleErrorBoundary>
        </main>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={handleClosePalette}
        onNavigate={navigateTo}
        onOpenFocus={() => setFocusOpen(true)}
      />
      <FocusDock
        open={focusOpen}
        onOpen={() => setFocusOpen(true)}
        onClose={() => setFocusOpen(false)}
      />
      {isOffline && (
        <div className="fixed top-3 right-3 z-50 px-3 py-1.5 rounded-full liquid-glass-strong text-[11px] font-semibold text-zeqon-warm">
          Offline — changes queued locally
        </div>
      )}
      <ToastBanner />
    </div>
  );
};

export function App() {
  return (
    <ZeqonProvider>
      <AppGate />
      <Analytics />
    </ZeqonProvider>
  );
}

const AppGate: React.FC = () => {
  const { authMode } = useZeqonData();
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window === 'undefined'
      ? '/'
      : `${window.location.pathname}${window.location.search}`
  );

  useEffect(() => {
    const onPop = () =>
      setRoutePath(`${window.location.pathname}${window.location.search}`);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const legalDoc = getLegalPage(routePath);
  if (legalDoc !== null) {
    return (
      <LegalPage
        page={legalDoc}
        onNavigateLegal={(next) => navigateSpa(`/${next}`)}
        onBack={() => navigateSpa('/')}
      />
    );
  }

  const routeError = getRouteErrorCode(routePath);
  if (routeError === 403 || routeError === 500) {
    return (
      <ErrorPage
        code={routeError}
        path={routePath}
        primaryLabel="Back to Zeqon"
        onPrimary={() => {
          window.history.replaceState(null, '', '/');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      />
    );
  }

  if (authMode === 'loading') {
    return (
      <div className="min-h-screen bg-zeqon-base text-zeqon-ink flex flex-col items-center justify-center gap-[14px]">
        <ZeqonLogo size={44} className="text-zeqon-ink" />
        <div className="font-serif text-[24px] tracking-[-0.02em]">Zeqon</div>
        <div className="zeqon-boot-bar" />
      </div>
    );
  }

  if (authMode === 'unauthenticated') {
    // Unknown paths (404) intentionally fall through to AuthPage while logged out
    // so deep links aren't blocked; explicit /403 and /500 error pages still render above.
    return (
      <>
        <AuthPage />
        <ToastBanner />
      </>
    );
  }

  if (routeError !== null) {
    return (
      <ErrorPage
        code={routeError}
        path={routePath}
        primaryLabel="Back to Zeqon"
        onPrimary={() => {
          window.history.replaceState(null, '', '/');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      />
    );
  }

  return (
    <>
      <NeonRealtimeSync />
      <ZeqonShell pathname={routePath} />
    </>
  );
};

export default App;
