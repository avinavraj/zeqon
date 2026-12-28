import React, { Component, Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthPage } from './features/auth/AuthPage';
import { CommandPalette } from './components/layout/CommandPalette';
import { NeonRealtimeSync } from './components/realtime/NeonRealtimeSync';
import { GlossIcon } from './components/icons/GlossIcon';
import { ZeqonLogo } from './components/icons/ZeqonLogo';
import { Sidebar } from './components/layout/Sidebar';
import { ErrorPage, type ErrorCode } from './components/ui/ErrorPage';
import { DashboardModule } from './features/dashboard/DashboardModule';
import { ZeqonProvider, useZeqon } from './context/ZeqonContext';
import { ModuleId } from './types/zeqon';

const TodosModule = lazy(() =>
  import('./features/todos/TodosModule').then((m) => ({ default: m.TodosModule }))
);
const HabitsModule = lazy(() =>
  import('./features/habits/HabitsModule').then((m) => ({ default: m.HabitsModule }))
);
const WorkoutsModule = lazy(() =>
  import('./features/workouts/WorkoutsModule').then((m) => ({ default: m.WorkoutsModule }))
);
const GoalsModule = lazy(() =>
  import('./features/goals/GoalsModule').then((m) => ({ default: m.GoalsModule }))
);
const GapsModule = lazy(() =>
  import('./features/gaps/GapsModule').then((m) => ({ default: m.GapsModule }))
);
const LeaderboardModule = lazy(() =>
  import('./features/leaderboard/LeaderboardModule').then((m) => ({
    default: m.LeaderboardModule,
  }))
);
const AchievementsModule = lazy(() =>
  import('./features/achievements/AchievementsModule').then((m) => ({
    default: m.AchievementsModule,
  }))
);
const SettingsModule = lazy(() =>
  import('./features/settings/SettingsModule').then((m) => ({
    default: m.SettingsModule,
  }))
);

interface BoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

class ModuleErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorPage
          code={500}
          embedded
          detail={this.state.error.message}
          primaryLabel="Retry View"
          onPrimary={() => this.setState({ error: null })}
          secondaryLabel="Reload App"
          onSecondary={() => window.location.reload()}
        />
      );
    }
    return this.props.children;
  }
}

const MODULE_PATHS: Record<ModuleId, string> = {
  dashboard: '/',
  todos: '/todos',
  habits: '/habits',
  workouts: '/workouts',
  goals: '/goals',
  gaps: '/gaps',
  leaderboard: '/leaderboard',
  achievements: '/achievements',
  settings: '/settings',
};

const PATH_TO_MODULE: Record<string, ModuleId> = {
  '/': 'dashboard',
  '/index.html': 'dashboard',
  '/dashboard': 'dashboard',
  '/todos': 'todos',
  '/habits': 'habits',
  '/workouts': 'workouts',
  '/goals': 'goals',
  '/gaps': 'gaps',
  '/leaderboard': 'leaderboard',
  '/achievements': 'achievements',
  '/settings': 'settings',
};

function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, '') || '/';
}

function getModuleFromPath(pathname: string): ModuleId {
  return PATH_TO_MODULE[normalizePathname(pathname)] ?? 'dashboard';
}

function getRouteErrorCode(pathname: string): ErrorCode | null {
  const clean = normalizePathname(pathname);
  if (clean in PATH_TO_MODULE) return null;
  if (clean === '/403' || clean === '/forbidden') return 403;
  if (clean === '/500') return 500;
  return 404;
}

const ZeqonShell: React.FC = () => {
  const [activeModule, setActiveModule] = useState<ModuleId>(() =>
    typeof window === 'undefined' ? 'dashboard' : getModuleFromPath(window.location.pathname)
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { toastMessage, dismissToast } = useZeqon();

  const navigateTo = useCallback((mod: ModuleId) => {
    setActiveModule(mod);
    if (typeof window === 'undefined') return;
    const targetPath = MODULE_PATHS[mod];
    const currentClean = normalizePathname(window.location.pathname);
    if (currentClean !== targetPath) {
      window.history.pushState({ module: mod }, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setActiveModule(getModuleFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const handleClosePalette = useCallback(() => setPaletteOpen(false), []);
  const handleOpenPalette = useCallback(() => setPaletteOpen(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const renderModule = () => {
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
      case 'settings':
        return <SettingsModule />;
    }
  };

  return (
    <div className="min-h-screen flex bg-zeqon-base text-zeqon-ink relative">
      <Sidebar
        activeModule={activeModule}
        onSelect={navigateTo}
        onOpenPalette={handleOpenPalette}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col overflow-x-clip">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 px-4 py-3 flex items-center justify-between liquid-glass-strong [transform:translateZ(0)]">
          <div className="flex items-center gap-2.5">
            <button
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
            {activeModule}
          </span>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1220px] w-full mx-auto">
          <ModuleErrorBoundary resetKey={activeModule}>
            <Suspense
              fallback={
                <div className="min-h-[320px] flex items-center justify-center">
                  <div className="zeqon-boot-bar" />
                </div>
              }
            >
              <div key={activeModule} className="animate-enter">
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
      />

      {/* Liquid Toast */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 liquid-glass-strong rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm animate-enter">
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
      )}
    </div>
  );
};

export function App() {
  return (
    <ZeqonProvider>
      <AppGate />
    </ZeqonProvider>
  );
}

const AppGate: React.FC = () => {
  const { authMode, toastMessage, dismissToast } = useZeqon();
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window === 'undefined' ? '/' : window.location.pathname
  );

  useEffect(() => {
    const onPop = () => setRoutePath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const routeError = getRouteErrorCode(routePath);
  if (routeError !== null) {
    return (
      <ErrorPage
        code={routeError}
        path={routePath}
        primaryLabel="Back to Zeqon"
        onPrimary={() => {
          window.history.replaceState(null, '', '/');
          setRoutePath('/');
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
    return (
      <>
        <AuthPage />
        {toastMessage && (
          <div className="fixed bottom-5 right-5 z-50 liquid-glass-strong rounded-2xl px-4 py-3 flex items-center gap-3 max-w-sm animate-enter">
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
        )}
      </>
    );
  }

  return (
    <>
      <NeonRealtimeSync />
      <ZeqonShell />
    </>
  );
};

export default App;
