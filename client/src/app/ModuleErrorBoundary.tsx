import React, { Component } from 'react';
import { ErrorPage } from '../components/ui/ErrorPage';

interface BoundaryProps {
  resetKey: string;
  children: React.ReactNode;
}

interface BoundaryState {
  error: Error | null;
}

export class ModuleErrorBoundary extends Component<BoundaryProps, BoundaryState> {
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
