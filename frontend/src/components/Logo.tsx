import { cn } from "@/lib/cn";

export function Logo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] border border-accent/25 bg-accent/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden="true"
        >
          <rect x="2" y="10" width="3" height="6" rx="1" fill="#35D07F" fillOpacity="0.5" />
          <rect x="7.5" y="6" width="3" height="10" rx="1" fill="#35D07F" fillOpacity="0.75" />
          <rect x="13" y="2" width="3" height="14" rx="1" fill="#35D07F" />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <span className="text-[15px] font-bold tracking-[0.12em] text-ink">REPLOG</span>
          <span className="mt-1 block text-[9px] font-medium uppercase tracking-[0.18em] text-ink-faint">
            Train. Track. Progress.
          </span>
        </div>
      )}
    </div>
  );
}
