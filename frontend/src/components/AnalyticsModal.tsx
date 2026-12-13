import { useState } from "react";
import {
  BarChart3,
  CalendarRange,
  Dumbbell,
  Layers,
  Repeat2,
  TrendingDown,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { Modal } from "@/components/Modal";
import { RangeTabs } from "@/components/RangeTabs";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { InlineLoading } from "@/components/LoadingState";
import { WeightRepsChart } from "@/charts/WeightRepsChart";
import { WeeklyProgressChart } from "@/charts/WeeklyProgressChart";
import { analyticsService } from "@/services/analyticsService";
import { useApi } from "@/lib/useApi";
import { formatISODate, formatNumber } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { AnalyticsRange, WorkoutEntry } from "@/types";

function Metric({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Dumbbell;
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-[#141915] p-3">
      <div className="flex items-center gap-1.5 text-ink-faint">
        <Icon className="h-3 w-3" />
        <span className="text-[10px] uppercase tracking-[0.08em]">{label}</span>
      </div>
      <p className="mt-1.5 text-lg font-semibold tabular-nums tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-ink-faint">{hint}</p>}
    </div>
  );
}

export function AnalyticsModal({
  entry,
  open,
  onClose,
}: {
  entry: WorkoutEntry | null;
  open: boolean;
  onClose: () => void;
}) {
  const [range, setRange] = useState<AnalyticsRange>("all");
  const { data, loading, error, reload } = useApi(
    () =>
      entry
        ? analyticsService.getAnalytics(entry.id, range)
        : Promise.reject(new Error("No exercise selected")),
    [entry?.id, range, open],
    open && Boolean(entry),
  );

  const summary = data?.summary;
  const volumeChange = summary?.volume_change_pct ?? null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? `${entry.exercise.name} analytics` : "Exercise analytics"}
      description={
        entry
          ? `${entry.muscle_group.name} · this chart only uses ${entry.exercise.name} history`
          : undefined
      }
      size="xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <RangeTabs value={range} onChange={setRange} />
          {summary && summary.sessions_count > 0 && (
            <span className="text-[10px] text-ink-faint">
              {summary.sessions_count} session{summary.sessions_count === 1 ? "" : "s"} ·{" "}
              {summary.total_sets} sets in range
            </span>
          )}
        </div>

        {loading && <InlineLoading label="Loading real workout history" />}
        {error && !loading && <ErrorState message={error} onRetry={() => void reload()} />}

        {!loading && data && summary && (
          <>
            <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              <Metric
                icon={Dumbbell}
                label="Total volume"
                value={`${formatNumber(summary.total_volume, 0)} kg`}
                hint={volumeChange !== null ? `${volumeChange > 0 ? "+" : ""}${volumeChange}% vs previous` : "No previous session in range"}
              />
              <Metric
                icon={Trophy}
                label="Highest weight"
                value={
                  summary.highest_weight > 0
                    ? `${formatNumber(summary.highest_weight, 2)} kg`
                    : "—"
                }
                hint={
                  summary.personal_record_date
                    ? `PR on ${formatISODate(summary.personal_record_date, "d MMM yyyy")}`
                    : "No sets recorded"
                }
              />
              <Metric
                icon={Repeat2}
                label="Highest reps"
                value={summary.highest_reps > 0 ? `${summary.highest_reps}` : "—"}
                hint="In a single set"
              />
              <Metric
                icon={Layers}
                label="Sessions"
                value={`${summary.sessions_count}`}
                hint={
                  summary.latest_performed_date
                    ? `Latest ${formatISODate(summary.latest_performed_date, "d MMM")}`
                    : undefined
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-line bg-[#141915] px-3.5 py-3 text-[11px]">
              <span className="flex items-center gap-1.5 text-ink-muted">
                <Trophy className="h-3.5 w-3.5 text-warning" />
                Best set:{" "}
                <span className="font-medium text-ink">
                  {summary.best_set
                    ? `${formatNumber(summary.best_set.weight_kg, 2)} kg × ${summary.best_set.reps} reps`
                    : "—"}
                </span>
              </span>
              {summary.best_set && (
                <span className="text-ink-faint">
                  {formatISODate(summary.best_set.date, "d MMM yyyy")} · Set{" "}
                  {summary.best_set.set_number}
                </span>
              )}
              {volumeChange !== null && (
                <span
                  className={cn(
                    "ml-auto flex items-center gap-1 font-medium",
                    volumeChange >= 0 ? "text-accent" : "text-danger",
                  )}
                >
                  {volumeChange >= 0 ? (
                    <TrendingUp className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingDown className="h-3.5 w-3.5" />
                  )}
                  {volumeChange > 0 ? "+" : ""}
                  {volumeChange}% volume
                </span>
              )}
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <section className="rounded-xl border border-line bg-[#121714] p-3.5">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-3.5 w-3.5 text-accent" />
                  <h3 className="text-xs font-semibold text-ink">Weight vs reps</h3>
                </div>
                <p className="mt-0.5 text-[10px] leading-4 text-ink-faint">
                  Each point is one recorded set. Compare load against repetitions.
                </p>
                <div className="mt-2">
                  {data.weight_reps.length === 0 ? (
                    <EmptyState
                      icon={BarChart3}
                      title="No sets in this range"
                      description="Choose a wider range or log another session for this exercise."
                      className="border-0 bg-transparent py-8"
                    />
                  ) : (
                    <WeightRepsChart data={data.weight_reps} />
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-line bg-[#121714] p-3.5">
                <div className="flex items-center gap-2">
                  <CalendarRange className="h-3.5 w-3.5 text-accent" />
                  <h3 className="text-xs font-semibold text-ink">Weight vs week</h3>
                </div>
                <p className="mt-0.5 text-[10px] leading-4 text-ink-faint">
                  Highest completed weight per session, plotted by calendar week.
                </p>
                <div className="mt-2">
                  {data.weekly.length === 0 ? (
                    <EmptyState
                      icon={CalendarRange}
                      title="No weekly history yet"
                      description="A weekly trend appears after a completed session in the selected range."
                      className="border-0 bg-transparent py-8"
                    />
                  ) : (
                    <>
                      <WeeklyProgressChart data={data.weekly} />
                      {data.weekly.length === 1 && (
                        <p className="mt-1 text-center text-[10px] text-ink-faint">
                          Log another session to see the trend between weeks.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
