import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Something went wrong while loading Jamboree.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Jamboree ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          friendly = `Database access notice (${parsed.operationType || 'read'}): ${parsed.error}`;
        }
      } catch {
        // Keep raw message if not JSON
      }

      return (
        <div className="min-h-screen bg-[#FCFBF7] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#EAE7DF] rounded-3xl p-8 text-center shadow-sm">
            <h1 className="font-display text-2xl font-bold text-[#18181B]">
              We hit a quick campus hiccup
            </h1>
            <p className="mt-3 text-sm text-[#52525B] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] transition-colors cursor-pointer"
            >
              Reload Jamboree
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
