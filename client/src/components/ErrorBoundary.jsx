import { useState } from 'react';
import { RefreshCw } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  reset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center p-6 text-slate-900">
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center max-w-md">
            <h2 className="text-xl font-bold text-rose-900 mb-2">Something went wrong</h2>
            <p className="text-sm text-rose-700 mb-4">
              {this.state.error?.message || 'An unexpected error occurred.'}
            </p>
            <button
              onClick={this.reset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-100 transition"
              type="button"
            >
              <RefreshCw size={16} aria-hidden="true" />
              Reload app
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}