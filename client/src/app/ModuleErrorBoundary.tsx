import React, { Component } from 'react';
import { ErrorPage } from '../components/ui/ErrorPage';
import { isStaleChunkError } from '../lib/errorCodes';

interface BoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

const CHUNK_RELOAD_KEY = 'zeqon_chunk_reload_at';

export class ModuleErrorBoundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  componentDidCatch(error: Error) {
    // Auto-reload once on stale lazy-chunk errors after a fresh deploy
    if (isStaleChunkError(error) && typeof window !== 'undefined') {
      try {
        const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
        const now = Date.now();
        if (now - last > 30_000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(now));
          window.location.reload();
        }
      } catch {
        // ignore storage errors and fall back to manual reload UI
      }
    }
  }

  componentDidUpdate(prevProps: BoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      const stale = isStaleChunkError(this.state.error);
      const currentPath =
        typeof window !== 'undefined' ? window.location.pathname : `/${this.props.resetKey}`;

      return (
        <ErrorPage
          code={500}
          embedded
          error={this.state.error}
          path={currentPath}
          detail={this.state.error.message}
          primaryLabel={stale ? 'Reload to Update' : 'Retry View'}
          onPrimary={() => {
            if (stale) {
              window.location.reload();
            } else {
              this.setState({ error: null });
            }
          }}
          secondaryLabel={stale ? 'Go Home' : 'Reload App'}
          onSecondary={() => {
            if (stale) {
              window.location.assign('/');
            } else {
              window.location.reload();
            }
          }}
        />
      );
    }
    return this.props.children;
  }
}
