import { useEffect, useMemo, useState } from "react";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { formatISODate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { SharedCalendarDay } from "@/types";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthKey(value: string): string {
  return value.slice(0, 7);
}

function groupNames(day: SharedCalendarDay | undefined): string {
  if (!day) return "";
  const you = day.you.map((group) => group.name).join(", ");
  const partner = day.partner.map((group) => group.name).join(", ");
  if (!you && !partner) return "No training recorded.";
  return `${you ? `You: ${you}.` : "You: rest day."} ${
    partner ? `Partner: ${partner}.` : "Partner: rest day."
  }${day.shared.length ? ` Shared: ${day.shared.map((group) => group.name).join(", ")}.` : ""}`;
}

export function SharedCalendar({
  days,
  startDate,
  endDate,
  partnerName,
}: {
  days: SharedCalendarDay[];
  startDate: string;
  endDate: string;
  partnerName: string;
}) {
  const dayMap = useMemo(
    () => new Map(days.map((day) => [day.date, day])),
    [days],
  );
  const latestActive = useMemo(() => {
    if (days.length === 0) return endDate;
    return days.reduce(
      (latest, day) => (day.date > latest ? day.date : latest),
      days[0].date,
    );
  }, [days, endDate]);

  const firstMonth = monthKey(startDate);
  const lastMonth = monthKey(endDate);
  const [month, setMonth] = useState(lastMonth);
  const [selected, setSelected] = useState(latestActive);

  useEffect(() => {
    setMonth(monthKey(endDate));
    setSelected(latestActive);
  }, [endDate, latestActive]);

  const monthStart = useMemo(() => startOfMonth(parseISO(`${month}-01`)), [month]);
  const gridStart = useMemo(
    () => startOfWeek(monthStart, { weekStartsOn: 1 }),
    [monthStart],
  );
  const gridEnd = useMemo(
    () => endOfWeek(endOfMonth(monthStart), { weekStartsOn: 1 }),
    [monthStart],
  );

  const cells = useMemo(() => {
    const result: Date[] = [];
    let cursor = gridStart;
    while (cursor <= gridEnd) {
      result.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return result;
  }, [gridStart, gridEnd]);

  const canGoBack = month > firstMonth;
  const canGoForward = month < lastMonth;
  const selectedDay = dayMap.get(selected);

  return (
    <section className="app-card overflow-hidden" aria-labelledby="shared-calendar-heading">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted">
            <CalendarDays className="h-4 w-4" />
          </span>
          <div>
            <h2
              id="shared-calendar-heading"
              className="text-sm font-semibold text-ink"
            >
              Shared training calendar
            </h2>
            <p className="mt-0.5 text-[10px] leading-5 text-ink-faint">
              Dates and muscle groups only. Weights, reps, notes and recovery stay
              private.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => setMonth(format(addMonths(monthStart, -1), "yyyy-MM"))}
            disabled={!canGoBack}
            className="btn-icon h-8 w-8"
            aria-label="Previous calendar month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[116px] text-center text-xs font-medium text-ink">
            {format(monthStart, "MMMM yyyy")}
          </span>
          <button
            type="button"
            onClick={() => setMonth(format(addMonths(monthStart, 1), "yyyy-MM"))}
            disabled={!canGoForward}
            className="btn-icon h-8 w-8"
            aria-label="Next calendar month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((label) => (
            <div
              key={label}
              className="pb-1 text-center text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-faint"
            >
              {label}
            </div>
          ))}
          {cells.map((cell) => {
            const iso = format(cell, "yyyy-MM-dd");
            const inMonth = cell >= monthStart && cell <= endOfMonth(monthStart);
            const inRange = iso >= startDate && iso <= endDate;
            const day = dayMap.get(iso);
            if (!inMonth) {
              return <div key={iso} className="aspect-square" aria-hidden="true" />;
            }
            const isSelected = iso === selected;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelected(iso)}
                aria-pressed={isSelected}
                aria-label={`${formatISODate(iso, "d MMMM yyyy")}. ${groupNames(day)}`}
                title={groupNames(day)}
                className={cn(
                  "group relative flex aspect-square min-h-9 flex-col items-center justify-center gap-1 rounded-md border text-[10px] tabular-nums transition",
                  inRange
                    ? "border-line/70 bg-[#141915] text-ink-muted hover:border-[#3d4941] hover:text-ink"
                    : "border-transparent text-ink-faint/40",
                  day && "bg-elevated text-ink",
                  day?.shared.length && "border-accent/45 bg-accent/[0.09]",
                  isSelected && "ring-1 ring-accent/70",
                )}
              >
                <span>{format(cell, "d")}</span>
                <span className="flex h-1.5 items-center gap-0.5">
                  {day && day.you.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  )}
                  {day && day.partner.length > 0 && (
                    <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line/70 pt-3 text-[10px] text-ink-faint">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            You trained
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-warning" />
            {partnerName} trained
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm border border-accent/45 bg-accent/[0.09]" />
            Same muscle group
          </span>
        </div>

        <div className="mt-3 rounded-lg border border-line bg-[#141915] px-3 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-ink">
              {formatISODate(selected, "EEEE, d MMMM yyyy")}
            </p>
            {selectedDay?.shared.length ? (
              <span className="badge border-accent/25 bg-accent/10 py-0.5 text-accent">
                Trained together
              </span>
            ) : null}
          </div>
          {!selectedDay ? (
            <p className="mt-1 text-[10px] leading-5 text-ink-faint">
              No training recorded by either of you on this date.
            </p>
          ) : (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-faint">
                  You
                </p>
                <p className="mt-1 text-[11px] leading-5 text-ink-muted">
                  {selectedDay.you.length
                    ? selectedDay.you.map((group) => group.name).join(", ")
                    : "Rest day"}
                </p>
              </div>
              <div>
                <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-ink-faint">
                  {partnerName}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-ink-muted">
                  {selectedDay.partner.length
                    ? selectedDay.partner.map((group) => group.name).join(", ")
                    : "Rest day"}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
