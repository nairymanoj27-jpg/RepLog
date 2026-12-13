import { cn } from "@/lib/cn";
import type { AnalyticsRange } from "@/types";

const ranges: { value: AnalyticsRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "3m", label: "3 months" },
  { value: "all", label: "All time" },
];

export function RangeTabs({
  value,
  onChange,
  label = "Analytics date range",
}: {
  value: AnalyticsRange;
  onChange: (value: AnalyticsRange) => void;
  label?: string;
}) {
  return (
    <div
      className="inline-flex rounded-lg border border-line bg-[#141915] p-0.5"
      role="group"
      aria-label={label}
    >
      {ranges.map((range) => (
        <button
          key={range.value}
          type="button"
          onClick={() => onChange(range.value)}
          aria-pressed={value === range.value}
          className={cn(
            "rounded-md px-2.5 py-1.5 text-[11px] font-medium transition",
            value === range.value
              ? "bg-elevated text-ink shadow-sm"
              : "text-ink-faint hover:text-ink-muted",
          )}
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}
