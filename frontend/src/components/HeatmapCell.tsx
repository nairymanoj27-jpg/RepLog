import { forwardRef } from "react";
import { cn } from "@/lib/cn";

const levelClasses = [
  "bg-[#222925] hover:border-[#3a453e]",
  "bg-heat-1 hover:border-accent/50",
  "bg-heat-2 hover:border-accent/60",
  "bg-heat-3 hover:border-accent/70",
  "bg-heat-4 shadow-[0_0_10px_-2px_rgba(53,208,127,0.55)] hover:border-accent",
];

export function heatLevel(exerciseCount: number): number {
  if (exerciseCount <= 0) return 0;
  if (exerciseCount === 1) return 1;
  if (exerciseCount === 2) return 2;
  if (exerciseCount === 3) return 3;
  return 4;
}

interface HeatmapCellProps {
  date: string;
  exerciseCount: number;
  label: string;
  tabIndex: number;
  className?: string;
  onSelect: (date: string) => void;
  onFocusDate: (date: string) => void;
}

export const HeatmapCell = forwardRef<HTMLButtonElement, HeatmapCellProps>(
  function HeatmapCell(
    { date, exerciseCount, label, tabIndex, className, onSelect, onFocusDate },
    ref,
  ) {
    const level = heatLevel(exerciseCount);
    return (
      <button
        ref={ref}
        type="button"
        tabIndex={tabIndex}
        data-date={date}
        data-level={level}
        aria-label={label}
        title={label}
        onMouseEnter={() => onFocusDate(date)}
        onFocus={() => onFocusDate(date)}
        onClick={() => onSelect(date)}
        className={cn(
          "h-3 w-3 rounded-[3px] border border-transparent transition duration-150 ease-calm",
          levelClasses[level],
          className,
        )}
      />
    );
  },
);
