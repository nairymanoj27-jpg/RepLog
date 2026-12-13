import { useMemo, useRef, useState } from "react";
import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";
import { CalendarDays, ChevronRight } from "lucide-react";
import { HeatmapCell } from "@/components/HeatmapCell";
import { formatISODate, heatmapWeekStart, toISODate, todayISO } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { Heatmap as HeatmapData, HeatmapDay } from "@/types";

const DAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];

export function Heatmap({
  data,
  onSelectDay,
}: {
  data: HeatmapData;
  onSelectDay: (date: string) => void;
}) {
  const dayMap = useMemo(
    () => new Map<string, HeatmapDay>(data.days.map((day) => [day.date, day])),
    [data.days],
  );
  const { weeks } = useMemo(() => {
    const start = parseISO(data.start_date);
    const end = parseISO(data.end_date);
    const gridStartDate = heatmapWeekStart(start);
    const totalDays = differenceInCalendarDays(end, gridStartDate) + 1;
    const weekCount = Math.ceil(totalDays / 7);
    const columns: Date[][] = [];
    for (let week = 0; week < weekCount; week += 1) {
      const days: Date[] = [];
      for (let day = 0; day < 7; day += 1) {
        days.push(addDays(gridStartDate, week * 7 + day));
      }
      columns.push(days);
    }
    return { weeks: columns };
  }, [data.start_date, data.end_date]);

  const monthLabels = useMemo(() => {
    let previousMonth = "";
    return weeks.map((week) => {
      const weekStartDate = week[0];
      const month = format(weekStartDate, "MMM");
      if (month !== previousMonth) {
        previousMonth = month;
        return month;
      }
      return "";
    });
  }, [weeks]);

  const defaultDate =
    dayMap.has(todayISO()) && todayISO() <= data.end_date
      ? todayISO()
      : data.end_date;
  const [activeDate, setActiveDate] = useState(defaultDate);
  const [focusDate, setFocusDate] = useState(defaultDate);
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const activeDay = dayMap.get(activeDate);

  const labelForDate = (date: string) => {
    const day = dayMap.get(date);
    const formatted = formatISODate(date, "d MMM yyyy");
    if (!day) return `${formatted}. No workout recorded.`;
    return `${formatted}. ${day.count} workout${day.count === 1 ? "" : "s"}, ${day.exercise_count} exercise${
      day.exercise_count === 1 ? "" : "s"
    }, ${day.muscle_groups.join(", ")}.`;
  };

  const focusCell = (date: string) => {
    setFocusDate(date);
    requestAnimationFrame(() => {
      cellRefs.current.get(date)?.focus();
    });
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = parseISO(focusDate);
    let next: Date | null = null;
    if (event.key === "ArrowRight") next = addDays(current, 7);
    if (event.key === "ArrowLeft") next = addDays(current, -7);
    if (event.key === "ArrowDown") next = addDays(current, 1);
    if (event.key === "ArrowUp") next = addDays(current, -1);
    if (event.key === "Home") next = parseISO(data.start_date);
    if (event.key === "End") next = parseISO(data.end_date);
    if (!next) return;
    const iso = toISODate(next);
    if (iso < data.start_date || iso > data.end_date) return;
    event.preventDefault();
    focusCell(iso);
  };

  const activeLabel = formatISODate(activeDate, "EEE, d MMM yyyy");

  return (
    <section className="app-card p-4 sm:p-5" aria-labelledby="heatmap-heading">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-accent" />
            <h2 id="heatmap-heading" className="text-sm font-semibold text-ink">
              Training activity
            </h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            Saved training over the last 12 months. Colour scales with exercises
            logged each day; days off stay dark.
          </p>
        </div>
        <div className="flex items-baseline gap-1.5 text-xs text-ink-muted">
          <span className="text-base font-semibold text-ink tabular-nums">
            {data.total_active_days}
          </span>
          active day{data.total_active_days === 1 ? "" : "s"}
        </div>
      </div>

      <div
        className={cn(
          "mt-4 flex min-h-8 items-center gap-2 rounded-lg border border-line/70 bg-[#141915] px-3 py-2 text-xs",
          activeDay ? "text-ink-muted" : "text-ink-faint",
        )}
        aria-live="polite"
      >
        <span className="font-medium text-ink">{activeLabel}</span>
        <span className="text-line">·</span>
        {activeDay ? (
          <span className="min-w-0 flex-1 truncate">
            {activeDay.count} workout{activeDay.count === 1 ? "" : "s"} ·{" "}
            {activeDay.exercise_count} exercise
            {activeDay.exercise_count === 1 ? "" : "s"} ·{" "}
            {activeDay.muscle_groups.join(", ")}
          </span>
        ) : (
          <span className="min-w-0 flex-1 truncate">No workout recorded</span>
        )}
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-ink-faint" aria-hidden="true" />
      </div>

      <div className="mt-4 overflow-x-auto pb-1">
        <div
          className="inline-flex min-w-max flex-col"
          role="grid"
          aria-label="Workout contribution heatmap"
          onKeyDown={handleKeyDown}
        >
          <div className="mb-1 flex gap-[3px] pl-[30px]" aria-hidden="true">
            {monthLabels.map((label, index) => (
              <div key={index} className="w-3 shrink-0">
                {label && (
                  <span className="block whitespace-nowrap text-[9px] font-medium uppercase tracking-wide text-ink-faint">
                    {label}
                  </span>
                )}
              </div>
            ))}
          </div>
          <div className="flex gap-[3px]">
            <div className="mr-1 flex w-[26px] flex-col gap-[3px]" aria-hidden="true">
              {DAY_LABELS.map((label, index) => (
                <div
                  key={index}
                  className="flex h-3 items-center text-[8px] leading-none text-ink-faint"
                >
                  {label}
                </div>
              ))}
            </div>
            {weeks.map((week, weekIndex) => (
              <div key={weekIndex} className="flex flex-col gap-[3px]">
                {week.map((dateValue) => {
                  const iso = toISODate(dateValue);
                  const inRange = iso >= data.start_date && iso <= data.end_date;
                  const day = dayMap.get(iso);
                  if (!inRange) {
                    return (
                      <div
                        key={iso}
                        className="h-3 w-3 rounded-[3px] bg-transparent"
                        aria-hidden="true"
                      />
                    );
                  }
                  return (
                    <HeatmapCell
                      key={iso}
                      ref={(element) => {
                        if (element) cellRefs.current.set(iso, element);
                        else cellRefs.current.delete(iso);
                      }}
                      date={iso}
                      exerciseCount={day?.exercise_count ?? 0}
                      label={labelForDate(iso)}
                      tabIndex={iso === focusDate ? 0 : -1}
                      onSelect={onSelectDay}
                      onFocusDate={(date) => {
                        setActiveDate(date);
                        setFocusDate(date);
                      }}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-4">
        <p className="text-[10px] text-ink-faint">
          Click any day to open its saved sessions.
        </p>
        <div className="flex items-center gap-1.5 text-[10px] text-ink-faint" aria-hidden="true">
          <span>Less</span>
          {[0, 1, 2, 3, 4].map((level) => (
            <span
              key={level}
              className={cn(
                "h-2.5 w-2.5 rounded-[2px]",
                level === 0 && "bg-heat-0",
                level === 1 && "bg-heat-1",
                level === 2 && "bg-heat-2",
                level === 3 && "bg-heat-3",
                level === 4 && "bg-heat-4",
              )}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </section>
  );
}
