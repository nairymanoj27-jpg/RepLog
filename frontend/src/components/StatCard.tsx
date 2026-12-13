import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "default" | "accent" | "warning";
  className?: string;
}) {
  return (
    <div className={cn("app-card p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-ink-muted">
          {label}
        </p>
        <span
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-lg border",
            tone === "accent" && "border-accent/20 bg-accent/10 text-accent",
            tone === "warning" && "border-warning/20 bg-warning/10 text-warning",
            tone === "default" && "border-line bg-elevated text-ink-muted",
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </span>
      </div>
      <p className="stat-value mt-3">{value}</p>
      {hint && <p className="mt-1 text-xs leading-5 text-ink-faint">{hint}</p>}
    </div>
  );
}
