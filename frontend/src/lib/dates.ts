import {
  addDays,
  differenceInCalendarDays,
  format,
  isAfter,
  isBefore,
  parseISO,
  startOfWeek,
} from "date-fns";

export const USER_TIMEZONE = "Asia/Kolkata";

/** YYYY-MM-DD for the current calendar date in Asia/Kolkata. */
export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: USER_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function parseISODate(value: string): Date {
  return parseISO(value);
}

export function formatISODate(value: string, pattern = "d MMM yyyy"): string {
  return format(parseISO(value), pattern);
}

export function formatLongDate(value: string): string {
  return format(parseISO(value), "EEEE, d MMMM yyyy");
}

export function formatShortDate(value: string): string {
  return format(parseISO(value), "d MMM");
}

export function formatMonthDay(value: string): string {
  return format(parseISO(value), "d MMM yyyy");
}

export function addDaysISO(value: string, days: number): string {
  return format(addDays(parseISO(value), days), "yyyy-MM-dd");
}

export function relativeDayLabel(value: string | null): string {
  if (!value) return "No workouts yet";
  const today = todayISO();
  const diff = differenceInCalendarDays(parseISO(today), parseISO(value));
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff > 1 && diff < 7) return `${diff} days ago`;
  if (diff < 0) return formatISODate(value, "d MMM yyyy");
  return formatISODate(value, "d MMM yyyy");
}

export function daysSince(value: string): number {
  return differenceInCalendarDays(parseISO(todayISO()), parseISO(value));
}

export function isToday(value: string): boolean {
  return value === todayISO();
}

export function isFuture(value: string): boolean {
  return isAfter(parseISO(value), parseISO(todayISO()));
}

export function isBeforeDate(a: string, b: string): boolean {
  return isBefore(parseISO(a), parseISO(b));
}

export function heatmapWeekStart(value: Date): Date {
  return startOfWeek(value, { weekStartsOn: 1 });
}

export function toISODate(value: Date): string {
  return format(value, "yyyy-MM-dd");
}

export function formatNumber(value: number, maximumFractionDigits = 1): string {
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits,
  }).format(value);
}

export function formatWeight(value: number): string {
  return `${formatNumber(value, 2)} kg`;
}

export function formatVolume(value: number): string {
  return `${formatNumber(value, 0)} kg`;
}
