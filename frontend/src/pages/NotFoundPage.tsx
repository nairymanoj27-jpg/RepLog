import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center py-8">
      <div className="app-card w-full max-w-lg p-6 text-center sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent">
          <Compass className="h-5 w-5" />
        </div>
        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
          404 · Off the log
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-ink">
          This page is not in your training record.
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-ink-muted">
          The link may be outdated, or the page may belong to a different workout log.
          Head back to the overview and continue from today.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <Link to="/" className="btn-primary">
            <ArrowLeft className="h-4 w-4" />
            Back to overview
          </Link>
          <Link to="/groups/chest" className="btn-secondary">
            Open a training log
          </Link>
        </div>
      </div>
    </div>
  );
}
