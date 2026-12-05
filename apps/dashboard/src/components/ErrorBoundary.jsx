import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, errorMessage: error?.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error, info) {
    console.error('ErrorBoundary:', error, info);
  }

  render() {
    if (this.state.hasError) {
      const isPageLevel = this.props.level === 'page';
      return (
        <div className={isPageLevel ? 'py-12 flex items-center justify-center' : 'min-h-screen bg-canvas flex items-center justify-center p-6'}>
          <div role="alert" className="max-w-md w-full bg-surface border border-sem-error/50 rounded-md p-5 space-y-3">
            <div className="flex items-center gap-2 text-sem-error">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <h2 className="text-sm font-semibold text-ink">
                {isPageLevel ? 'View failed to render' : 'Control plane UI error'}
              </h2>
            </div>
            <p className="text-xs font-mono text-ink-secondary bg-inset border border-hairline rounded p-2.5 break-words">
              {this.state.errorMessage}
            </p>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' });
                  this.props.onReset?.();
                }}
                className="px-3 py-1.5 bg-elevated hover:bg-canvas border border-hairline-strong text-ink text-xs font-medium rounded transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              {!isPageLevel && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3 py-1.5 bg-accent hover:bg-accent-hover text-accent-fg text-xs font-semibold rounded transition-colors cursor-pointer"
                >
                  Reload page
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
