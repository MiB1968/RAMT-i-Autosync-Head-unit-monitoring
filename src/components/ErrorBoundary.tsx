import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button, Card } from '../ui';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('RAMTi ErrorBoundary caught:', error, errorInfo);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendlyMessage = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage) as {
          error?: string;
          operationType?: string;
          path?: string;
        };
        if (parsed.error && parsed.operationType) {
          friendlyMessage = `Cloud storage ${parsed.operationType} failed (${parsed.path || 'unknown path'}): ${parsed.error}`;
        }
      } catch {
        // Not JSON
      }

      return (
        <div className="app-bg app-weave flex min-h-dvh items-center justify-center p-4 text-ink">
          <Card glass className="relative z-10 w-full max-w-lg p-6 shadow-e2">
            <div className="mb-3 flex items-center gap-2.5 text-danger">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="font-display text-title font-semibold text-ink">
                Application Recovery Required
              </h2>
            </div>
            <p className="mb-6 break-words text-body leading-relaxed text-ink-2">
              {friendlyMessage}
            </p>
            <Button variant="primary" icon={RotateCcw} onClick={this.handleReset}>
              Reload RAMTi AUTOSYNC
            </Button>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
