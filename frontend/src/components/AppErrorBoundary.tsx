import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends Component<
  { children: ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("REPLOG render error", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4">
        <div className="app-card w-full max-w-lg p-6 text-center sm:p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-danger/25 bg-danger/10">
            <AlertTriangle className="h-5 w-5 text-danger" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-ink">
            Something interrupted the page
          </h1>
          <p className="mt-2 text-sm leading-6 text-ink-muted">
            Your saved workouts are safe. Reload the app to continue; if this keeps
            happening, check the browser console for details.
          </p>
          <button
            type="button"
            className="btn-primary mx-auto mt-5"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="h-4 w-4" />
            Reload REPLOG
          </button>
        </div>
      </div>
    );
  }
}
