import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("h-4 w-4 animate-spin", className)} aria-hidden="true" />;
}

export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="app-card p-5" aria-hidden="true">
      <div className="skeleton h-4 w-1/3" />
      <div className="mt-4 space-y-2.5">
        {Array.from({ length: rows }).map((_, index) => (
          <div
            key={index}
            className="skeleton h-10 w-full"
            style={{ opacity: 1 - index * 0.12 }}
          />
        ))}
      </div>
    </div>
  );
}

export function PageLoading({ label = "Loading your dashboard" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-ink-muted">
      <Spinner className="h-5 w-5 text-accent" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function FullPageLoading() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-bg gap-4">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-accent/25 bg-accent/10">
        <Spinner className="h-5 w-5 text-accent" />
      </div>
      <p className="text-xs uppercase tracking-[0.2em] text-ink-faint">
        Loading REPLOG
      </p>
    </div>
  );
}

export function InlineLoading({ label = "Loading" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-muted">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}
