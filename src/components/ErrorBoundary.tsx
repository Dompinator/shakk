import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#161512] text-[#F4F1EA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#262421] border border-[#3A3733] rounded-xl p-6 space-y-4">
            <h1 className="font-display text-2xl font-bold text-[#F4F1EA]">
              Something went wrong
            </h1>
            <p className="text-sm text-[#B7B2A8] break-words">
              {this.state.message}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-[#81B64C] hover:bg-[#93C75D] text-[#141311] text-sm font-semibold rounded-lg transition-colors whitespace-nowrap"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
