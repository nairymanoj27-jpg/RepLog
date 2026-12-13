import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowDown,
  CalendarCheck2,
  CalendarDays,
  ChevronRight,
  Clock,
  Dumbbell,
  Flame,
  Plus,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Heatmap } from "@/components/Heatmap";
import { MuscleGroupCard } from "@/components/MuscleGroupCard";
import { RecoveryPrompt } from "@/components/RecoveryPrompt";
import { StatCard } from "@/components/StatCard";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PageLoading } from "@/components/LoadingState";
import { DayDetailsDialog } from "@/components/DayDetailsDialog";
import { dashboardService } from "@/services/dashboardService";
import { useApi } from "@/lib/useApi";
import {
  formatISODate,
  formatLongDate,
  formatNumber,
  relativeDayLabel,
} from "@/lib/dates";
import { groupMeta } from "@/lib/muscleGroups";
import { cn } from "@/lib/cn";

function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold tracking-tight text-ink">{title}</h2>
        {description && <p className="mt-1 text-xs text-ink-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function DashboardPage() {
  const { data, loading, error, reload, setData } = useApi(
    dashboardService.getDashboard,
    [],
  );
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [dayOpen, setDayOpen] = useState(false);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);

  const openDay = (date: string) => {
    setSelectedDay(date);
    setDayOpen(true);
  };

  const handleRecoveryResolved = (sessionId: string) => {
    setData((current) =>
      current
        ? {
            ...current,
            pending_recovery: current.pending_recovery.filter(
              (item) => item.session_id !== sessionId,
            ),
          }
        : current,
    );
    void reload();
  };

  if (loading) return <PageLoading />;
  if (error) return <ErrorState message={error} onRetry={() => void reload()} />;
  if (!data) return null;

  const firstName = data.header.display_name.split(" ")[0] || data.header.display_name;
  const pendingCount = data.pending_recovery.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            {formatLongDate(data.header.today)}
          </p>
          <h1 className="mt-2 text-[28px] font-semibold tracking-[-0.03em] text-ink sm:text-[34px]">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-muted">
            {pendingCount > 0
              ? `${pendingCount} recovery check-in${pendingCount === 1 ? "" : "s"} waiting. Answer them to keep progression honest.`
              : "Your log is up to date. Train with intent, then record what actually happened."}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            document.getElementById("muscle-groups")?.scrollIntoView({ behavior: "smooth" })
          }
          className="btn-primary w-full sm:w-auto"
        >
          <Plus className="h-4 w-4" />
          Log a workout
          <ArrowDown className="h-3.5 w-3.5 opacity-70" />
        </button>
      </div>

      <div className="app-card grid grid-cols-3 divide-x divide-line overflow-hidden">
        {[
          {
            icon: Flame,
            label: "Current streak",
            value: `${data.header.current_streak}`,
            suffix: data.header.current_streak === 1 ? "day" : "days",
            accent: true,
          },
          {
            icon: CalendarCheck2,
            label: "Workout days",
            value: `${data.header.total_workout_days}`,
            suffix: "all time",
          },
          {
            icon: Dumbbell,
            label: "Exercises",
            value: `${data.header.total_exercises}`,
            suffix: "recorded",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="flex flex-col gap-2 px-3 py-3.5 sm:flex-row sm:items-center sm:gap-3 sm:px-5 sm:py-4"
          >
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border",
                item.accent
                  ? "border-accent/20 bg-accent/10 text-accent"
                  : "border-line bg-elevated text-ink-muted",
              )}
            >
              <item.icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold leading-none tracking-tight text-ink tabular-nums sm:text-xl">
                {item.value}
                <span className="ml-1.5 text-[10px] font-normal text-ink-faint">
                  {item.suffix}
                </span>
              </p>
              <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                {item.label}
              </p>
            </div>
          </div>
        ))}
      </div>

      {safetyWarning && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/[0.07] px-4 py-3.5"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-danger">Recovery safety notice</p>
            <p className="mt-0.5 text-xs leading-5 text-[#efb9b9]">{safetyWarning}</p>
          </div>
          <button
            type="button"
            onClick={() => setSafetyWarning(null)}
            className="btn-icon h-7 w-7 shrink-0"
            aria-label="Dismiss safety notice"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {pendingCount > 0 && (
        <section className="space-y-3" aria-labelledby="recovery-heading">
          <SectionHeading
            title="Recovery check-ins"
            description="One question per muscle group, linked to that exact workout session."
            action={
              <span className="badge border-warning/25 bg-warning/10 text-warning">
                <Clock className="h-3 w-3" />
                {pendingCount} pending
              </span>
            }
          />
          <div className="grid gap-3 xl:grid-cols-2">
            {data.pending_recovery.map((prompt) => (
              <RecoveryPrompt
                key={prompt.session_id}
                prompt={prompt}
                onResolved={handleRecoveryResolved}
                onSafetyWarning={setSafetyWarning}
              />
            ))}
          </div>
        </section>
      )}

      <Heatmap data={data.heatmap} onSelectDay={openDay} />

      <section id="muscle-groups" className="scroll-mt-24 space-y-3">
        <SectionHeading
          title="Muscle groups"
          description="Six independent logs, recovery streaks and progression states."
          action={
            <span className="hidden items-center gap-1.5 text-[10px] text-ink-faint sm:flex">
              <Sparkles className="h-3 w-3 text-accent" />
              Independent progression
            </span>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.muscle_groups.map((card) => (
            <MuscleGroupCard key={card.muscle_group.id} card={card} />
          ))}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <section className="space-y-3" aria-labelledby="overview-heading">
            <SectionHeading
              title="Training overview"
              description="Calculated from saved sessions, not page visits."
            />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                icon={CalendarDays}
                label="This week"
                value={data.statistics.sessions_this_week}
                hint="Sessions"
                tone="accent"
              />
              <StatCard
                icon={CalendarCheck2}
                label="This month"
                value={data.statistics.workout_days_this_month}
                hint="Workout days"
              />
              <StatCard
                icon={Dumbbell}
                label="All exercises"
                value={data.statistics.total_exercises}
                hint="Entries recorded"
              />
              <StatCard
                icon={Trophy}
                label="Most trained"
                value={
                  <span className="text-lg">
                    {data.statistics.most_trained_group?.name ?? "—"}
                  </span>
                }
                hint={
                  data.statistics.most_trained_group
                    ? `${data.statistics.most_trained_group_sessions} sessions`
                    : "No sessions yet"
                }
                tone="warning"
              />
            </div>
          </section>

          <section className="app-card p-4 sm:p-5" aria-labelledby="pr-heading">
            <div className="flex items-center justify-between">
              <div>
                <h2 id="pr-heading" className="text-sm font-semibold text-ink">
                  Recent personal records
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Heaviest completed set per exercise in the last 30 days.
                </p>
              </div>
              <Trophy className="h-4 w-4 text-warning" />
            </div>
            {data.statistics.recent_personal_records.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-line bg-[#141915] px-4 py-6 text-center">
                <p className="text-xs text-ink-muted">
                  No recent records yet. Beat your best set and it will appear here.
                </p>
              </div>
            ) : (
              <div className="mt-3 divide-y divide-line/70">
                {data.statistics.recent_personal_records.map((record) => (
                  <Link
                    key={record.exercise_id}
                    to={`/groups/${record.muscle_group.slug}?date=${record.date}`}
                    className="group flex items-center gap-3 py-3 transition first:pt-0 last:pb-0"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-warning/20 bg-warning/[0.08] text-warning">
                      <Trophy className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">
                        {record.exercise_name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ink-faint">
                        {record.muscle_group.name} ·{" "}
                        {formatISODate(record.date, "d MMM yyyy")}
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-ink">
                      {formatNumber(record.weight_kg, 2)} kg × {record.reps}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-ink-faint transition group-hover:text-accent" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="app-card p-4 sm:p-5" aria-labelledby="recent-heading">
          <div className="flex items-center justify-between">
            <h2 id="recent-heading" className="text-sm font-semibold text-ink">
              Recent sessions
            </h2>
            <span className="text-[10px] text-ink-faint">Latest 6</span>
          </div>
          {data.recent_sessions.length === 0 ? (
            <EmptyState
              icon={Dumbbell}
              title="No saved sessions"
              description="Open a muscle group below and save your first exercise."
              className="mt-3 border-0 bg-transparent px-2 py-8"
            />
          ) : (
            <div className="mt-2 divide-y divide-line/70">
              {data.recent_sessions.map((session) => {
                const meta = groupMeta(session.muscle_group.slug);
                const Icon = meta.icon;
                return (
                  <Link
                    key={session.id}
                    to={`/groups/${session.muscle_group.slug}?date=${session.workout_date}`}
                    className="group flex items-center gap-3 py-2.5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted transition group-hover:border-accent/25 group-hover:text-accent">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-ink">
                        {session.muscle_group.name}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ink-faint">
                        {relativeDayLabel(session.workout_date)} · {session.entry_count}{" "}
                        exercise{session.entry_count === 1 ? "" : "s"}
                      </p>
                    </div>
                    <span className="text-[10px] tabular-nums text-ink-muted">
                      {formatNumber(session.total_volume, 0)} kg
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
          <Link
            to="/groups/chest"
            className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-line bg-[#141915] px-3 py-2 text-[11px] text-ink-muted transition hover:border-accent/30 hover:text-accent"
          >
            Open a training log
            <ChevronRight className="h-3 w-3" />
          </Link>
        </section>
      </div>

      <p className="pb-2 text-center text-[10px] leading-5 text-ink-faint">
        REPLOG · All metrics come from saved database records. Recovery prompts stay
        pending until answered.
      </p>

      <DayDetailsDialog
        date={selectedDay}
        open={dayOpen}
        onClose={() => setDayOpen(false)}
      />
    </div>
  );
}
