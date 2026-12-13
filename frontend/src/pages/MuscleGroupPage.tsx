import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { isValid, parseISO } from "date-fns";
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  HeartPulse,
  History,
  Layers,
  LayoutDashboard,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { WorkoutForm, type WorkoutFormResult } from "@/components/WorkoutForm";
import { WorkoutHistory } from "@/components/WorkoutHistory";
import { RecoveryPrompt } from "@/components/RecoveryPrompt";
import { ProgressionAlert } from "@/components/ProgressionAlert";
import { AnalyticsModal } from "@/components/AnalyticsModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PageLoading, Spinner } from "@/components/LoadingState";
import { ErrorState } from "@/components/ErrorState";
import { workoutService } from "@/services/workoutService";
import { progressionService } from "@/services/progressionService";
import { recoveryService } from "@/services/recoveryService";
import { useApi } from "@/lib/useApi";
import { useToast } from "@/contexts/ToastContext";
import { groupMeta } from "@/lib/muscleGroups";
import {
  addDaysISO,
  formatISODate,
  formatNumber,
  formatVolume,
  isFuture,
  relativeDayLabel,
  todayISO,
} from "@/lib/dates";
import { cn } from "@/lib/cn";
import type {
  FeedbackResponse,
  MuscleGroup,
  PendingRecovery,
  Progression,
  WorkoutEntry,
  WorkoutSession,
} from "@/types";

interface GroupPageData {
  group: MuscleGroup;
  session: WorkoutSession | null;
  recent: WorkoutSession[];
  progression: Progression;
  pending: PendingRecovery[];
}

const feedbackLabels: Record<FeedbackResponse, string> = {
  painful: "Painful",
  moderate: "Moderate soreness",
  feels_good: "Feels good",
  nothing: "No soreness",
};

const eventLabels: Record<string, string> = {
  triggered: "Review triggered",
  acknowledged: "Review acknowledged",
  dismissed: "Review dismissed",
};

function normalizeDate(raw: string | null): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return todayISO();
  if (!isValid(parseISO(raw)) || isFuture(raw)) return todayISO();
  return raw;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ProgressionSummary({ progression }: { progression: Progression }) {
  const count = Math.min(progression.consecutive_nothing_count, 3);
  const isPending = progression.review_pending;

  return (
    <section className="app-card p-4" aria-labelledby="progression-status-heading">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 id="progression-status-heading" className="text-sm font-semibold text-ink">
            Progression
          </h2>
        </div>
        <span
          className={cn(
            "badge",
            isPending
              ? "border-accent/25 bg-accent/10 text-accent"
              : "border-line bg-elevated text-ink-muted",
          )}
        >
          {isPending ? "Review ready" : "Monitoring"}
        </span>
      </div>

      <div
        className="mt-4 grid grid-cols-3 gap-1.5"
        role="img"
        aria-label={`${count} of 3 consecutive no-soreness check-ins`}
      >
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className={cn(
              "h-1.5 rounded-full transition",
              index < count ? "bg-accent" : "bg-line",
            )}
          />
        ))}
      </div>
      <p className="mt-2.5 text-[11px] leading-5 text-ink-muted">
        <span className="font-medium text-ink">
          {progression.consecutive_nothing_count} consecutive
        </span>{" "}
        “no soreness” check-in
        {progression.consecutive_nothing_count === 1 ? "" : "s"}. Three in a row opens a
        progression review for this muscle group.
      </p>

      {progression.suppressed && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/[0.06] px-2.5 py-2.5 text-[10px] leading-5 text-[#efb9b9]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
          <span>
            Pain reported in your latest recovery check-in. Weight increases are paused
            until a later check-in clears it.
          </span>
        </div>
      )}

      <dl className="mt-3 space-y-1.5 text-[10px]">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-ink-faint">Last reviewed</dt>
          <dd className="tabular-nums text-ink-muted">
            {formatDateTime(progression.last_reviewed_at)}
          </dd>
        </div>
        {progression.review_triggered_at && (
          <div className="flex items-center justify-between gap-3">
            <dt className="text-ink-faint">Review opened</dt>
            <dd className="tabular-nums text-ink-muted">
              {formatDateTime(progression.review_triggered_at)}
            </dd>
          </div>
        )}
      </dl>

      {progression.history.length > 0 && (
        <div className="mt-3 border-t border-line/70 pt-2.5">
          <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-ink-faint">
            <History className="h-3 w-3" />
            Recent review events
          </p>
          <div className="mt-1.5 space-y-1">
            {progression.history.slice(0, 3).map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-2 text-[10px]"
              >
                <span className="text-ink-muted">
                  {eventLabels[event.event_type] ?? event.event_type}
                </span>
                <span className="text-ink-faint">
                  {formatDateTime(event.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <p className="mt-3 flex items-start gap-1.5 border-t border-line/70 pt-2.5 text-[10px] leading-5 text-ink-faint">
        <TrendingUp className="mt-0.5 h-3 w-3 shrink-0 text-accent/80" />
        Suggestions are based on real sets from your last two sessions. Weight is never
        changed automatically.
      </p>
    </section>
  );
}

export function MuscleGroupPage() {
  const { slug = "" } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { toast } = useToast();
  const selectedDate = normalizeDate(searchParams.get("date"));
  const today = todayISO();

  const [editingEntry, setEditingEntry] = useState<WorkoutEntry | null>(null);
  const [analyticsEntry, setAnalyticsEntry] = useState<WorkoutEntry | null>(null);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<
    { kind: "entry"; entry: WorkoutEntry } | { kind: "session"; session: WorkoutSession } | null
  >(null);
  const [deleting, setDeleting] = useState(false);
  const [progressionAction, setProgressionAction] = useState<
    "acknowledge" | "dismiss" | null
  >(null);
  const [safetyWarning, setSafetyWarning] = useState<string | null>(null);

  const { data, loading, error, reload, setData } = useApi<GroupPageData>(async () => {
    const groups = await workoutService.listGroups();
    const group = groups.find((item) => item.slug === slug);
    if (!group) {
      throw new Error("That muscle group does not exist.");
    }
    const [day, recent, progression, pending] = await Promise.all([
      workoutService.listWorkouts({
        muscle_group_id: group.id,
        date: selectedDate,
        limit: 1,
      }),
      workoutService.listWorkouts({ muscle_group_id: group.id, limit: 40 }),
      progressionService.getProgression(group.id),
      recoveryService.getPending(),
    ]);
    return {
      group,
      session: day.items[0] ?? null,
      recent: recent.items,
      progression,
      pending: pending.items,
    };
  }, [slug, selectedDate]);

  useEffect(() => {
    setEditingEntry(null);
    setAnalyticsOpen(false);
    setConfirmTarget(null);
    setSafetyWarning(null);
  }, [slug, selectedDate]);

  useEffect(() => {
    const raw = searchParams.get("date");
    if (raw && raw !== selectedDate) {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          next.set("date", selectedDate);
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, selectedDate, setSearchParams]);

  const suggestions = useMemo(() => {
    if (!data) return [];
    const names = new Set<string>();
    const add = (session: WorkoutSession | null) => {
      session?.entries.forEach((entry) => names.add(entry.exercise.name));
    };
    add(data.session);
    data.recent.forEach(add);
    return Array.from(names)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, 40);
  }, [data]);

  if (loading && (!data || data.group.slug !== slug)) {
    return <PageLoading label="Loading this training log" />;
  }

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="Training log"
          title="This log is unavailable"
          description="The selected muscle group could not be loaded. Check the link or try again."
        />
        <ErrorState message={error} onRetry={() => void reload()} />
        <Link to="/" className="btn-secondary w-fit">
          <LayoutDashboard className="h-4 w-4" />
          Back to overview
        </Link>
      </div>
    );
  }

  if (!data || data.group.slug !== slug) {
    return <PageLoading label="Loading this training log" />;
  }

  const { group, progression } = data;
  const session =
    data.session && data.session.workout_date === selectedDate ? data.session : null;
  const meta = groupMeta(group.slug);
  const GroupIcon = meta.icon;
  const entryCount = session?.entries.length ?? 0;
  const totalSets = session?.entries.reduce((sum, entry) => sum + entry.sets.length, 0) ?? 0;
  const limitReached = entryCount >= 5;
  const pendingForSession =
    data.pending.find((item) => item.session_id === session?.id) ?? null;
  const otherPending = data.pending.filter(
    (item) =>
      item.muscle_group.slug === group.slug && item.session_id !== session?.id,
  );
  const recentSessions = data.recent
    .filter((item) => item.workout_date !== selectedDate)
    .slice(0, 6);
  const isToday = selectedDate === today;
  const nextDisabled = isToday;
  const feedback = session?.recovery_feedback ?? null;

  const changeDate = (value: string) => {
    const safe =
      /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)) && !isFuture(value)
        ? value
        : today;
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.set("date", safe);
        return next;
      },
      { replace: true },
    );
  };

  const handleCreate = async (result: WorkoutFormResult) => {
    await workoutService.createEntry({
      muscle_group_id: group.id,
      workout_date: selectedDate,
      exercise_name: result.exercise_name,
      notes: result.notes,
      sets: result.sets,
    });
    toast({
      title: "Exercise saved",
      description: `${result.exercise_name} · ${formatISODate(selectedDate, "d MMM")}`,
      variant: "success",
    });
    await reload();
  };

  const handleUpdate = async (result: WorkoutFormResult) => {
    if (!editingEntry) return;
    await workoutService.updateEntry(editingEntry.id, {
      exercise_name: result.exercise_name,
      notes: result.notes,
      sets: result.sets,
    });
    toast({
      title: "Exercise updated",
      description: `${result.exercise_name} · 3 sets saved`,
      variant: "success",
    });
    setEditingEntry(null);
    await reload();
  };

  const handleDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    try {
      if (confirmTarget.kind === "entry") {
        await workoutService.deleteEntry(confirmTarget.entry.id);
        if (editingEntry?.id === confirmTarget.entry.id) setEditingEntry(null);
        toast({
          title: "Exercise deleted",
          description: confirmTarget.entry.exercise.name,
          variant: "success",
        });
      } else {
        await workoutService.deleteSession(confirmTarget.session.id);
        setEditingEntry(null);
        toast({
          title: "Session deleted",
          description: `${group.name} · ${formatISODate(confirmTarget.session.workout_date, "d MMM yyyy")}`,
          variant: "success",
        });
      }
      setConfirmTarget(null);
      await reload();
    } catch (err) {
      toast({
        title: "Could not delete",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleProgression = async (action: "acknowledge" | "dismiss") => {
    setProgressionAction(action);
    try {
      const updated =
        action === "acknowledge"
          ? await progressionService.acknowledge(group.id)
          : await progressionService.dismiss(group.id);
      setData((current) => (current ? { ...current, progression: updated } : current));
      toast({
        title: action === "acknowledge" ? "Review acknowledged" : "Review dismissed",
        description: "The review is closed and preserved in your history.",
        variant: "success",
      });
    } catch (err) {
      toast({
        title: "Could not update the review",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setProgressionAction(null);
    }
  };

  const openAnalytics = (entry: WorkoutEntry) => {
    setAnalyticsEntry(entry);
    setAnalyticsOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Training log"
        title={
          <span className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
              <GroupIcon className="h-5 w-5" />
            </span>
            {group.name}
          </span>
        }
        description={meta.tagline}
        actions={
          <Link to="/" className="btn-secondary">
            <LayoutDashboard className="h-4 w-4" />
            Overview
          </Link>
        }
      />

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

      {progression.review_pending && (
        <ProgressionAlert
          progression={progression}
          actionLoading={progressionAction}
          onAcknowledge={() => handleProgression("acknowledge")}
          onDismiss={() => handleProgression("dismiss")}
        />
      )}

      <section className="app-card overflow-hidden" aria-labelledby="training-day-heading">
        <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-elevated text-ink-muted">
              <CalendarDays className="h-4 w-4" />
            </span>
            <div>
              <p className="eyebrow">Training day</p>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2
                  id="training-day-heading"
                  className="text-base font-semibold tracking-tight text-ink"
                >
                  {formatISODate(selectedDate, "EEEE, d MMMM yyyy")}
                </h2>
                <span className="badge border-line bg-elevated text-ink-muted">
                  {relativeDayLabel(selectedDate)}
                </span>
                {loading && <Spinner className="h-3.5 w-3.5 text-accent" />}
              </div>
              <p className="mt-1 text-xs text-ink-muted">
                {entryCount === 0
                  ? "No exercises saved yet for this group and date."
                  : `${entryCount} of 5 exercises saved · ${totalSets} sets`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-line bg-[#121714] p-1">
              <button
                type="button"
                onClick={() => changeDate(addDaysISO(selectedDate, -1))}
                className="btn-icon h-8 w-8"
                aria-label="Previous day"
                title="Previous day"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                value={selectedDate}
                max={today}
                onChange={(event) => {
                  if (event.target.value) changeDate(event.target.value);
                }}
                aria-label="Select workout date"
                className="h-8 rounded-md border border-transparent bg-transparent px-1.5 text-xs text-ink transition hover:border-line focus:border-accent/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => changeDate(addDaysISO(selectedDate, 1))}
                disabled={nextDisabled}
                className="btn-icon h-8 w-8"
                aria-label="Next day"
                title="Next day"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => changeDate(today)}
              disabled={isToday}
              className="btn-secondary min-h-9 px-3 text-xs"
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              Today
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 divide-x divide-line border-t border-line">
          {[
            {
              icon: Dumbbell,
              label: "Exercises",
              value: `${entryCount}`,
              suffix: "/ 5",
            },
            {
              icon: Layers,
              label: "Sets",
              value: `${totalSets}`,
              suffix: totalSets === 1 ? "set" : "sets",
            },
            {
              icon: TrendingUp,
              label: "Volume",
              value: session ? formatVolume(session.total_volume) : "—",
              suffix: "",
            },
          ].map((metric) => (
            <div key={metric.label} className="flex items-center gap-2.5 px-3 py-3 sm:px-5">
              <span className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-line bg-elevated text-ink-muted sm:flex">
                <metric.icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tabular-nums text-ink">
                  {metric.value}
                  {metric.suffix && (
                    <span className="ml-1 text-[10px] font-normal text-ink-faint">
                      {metric.suffix}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-ink-muted">
                  {metric.label}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {pendingForSession && (
        <RecoveryPrompt
          prompt={pendingForSession}
          onResolved={() => {
            void reload();
          }}
          onSafetyWarning={setSafetyWarning}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <div id="workout-form-anchor" className="scroll-mt-24">
            {editingEntry ? (
              <WorkoutForm
                key={`edit-${editingEntry.id}`}
                mode="edit"
                workoutDate={selectedDate}
                initialEntry={editingEntry}
                suggestions={suggestions}
                limitReached={limitReached}
                entryCount={entryCount}
                onSubmit={handleUpdate}
                onCancel={() => setEditingEntry(null)}
              />
            ) : (
              <WorkoutForm
                key={`create-${group.id}-${selectedDate}`}
                mode="create"
                workoutDate={selectedDate}
                suggestions={suggestions}
                limitReached={limitReached}
                entryCount={entryCount}
                onSubmit={handleCreate}
              />
            )}
          </div>

          <WorkoutHistory
            session={session}
            loading={false}
            onEdit={(entry) => {
              setEditingEntry(entry);
              window.setTimeout(() => {
                document
                  .getElementById("workout-form-anchor")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 40);
            }}
            onDeleteEntry={(entry) => setConfirmTarget({ kind: "entry", entry })}
            onAnalytics={openAnalytics}
            onDeleteSession={(target) =>
              setConfirmTarget({ kind: "session", session: target })
            }
          />
        </div>

        <aside className="space-y-4" aria-label="Session context">
          <section className="app-card p-4" aria-labelledby="recovery-status-heading">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HeartPulse className="h-4 w-4 text-accent" />
                <h2 id="recovery-status-heading" className="text-sm font-semibold text-ink">
                  Recovery
                </h2>
              </div>
              {feedback ? (
                <span className="badge border-accent/20 bg-accent/[0.07] text-accent">
                  <Check className="h-3 w-3" />
                  Logged
                </span>
              ) : (
                <span className="badge border-line bg-elevated text-ink-muted">
                  {session ? "Open" : "No session"}
                </span>
              )}
            </div>

            {!session && (
              <p className="mt-3 text-[11px] leading-5 text-ink-muted">
                Save an exercise for this date to create a session. Recovery check-ins
                open the following day and stay linked to that exact session.
              </p>
            )}

            {session && !feedback && isToday && (
              <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-line bg-[#141915] px-3 py-3">
                <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-ink-faint" />
                <div>
                  <p className="text-xs font-medium text-ink">Check-in unlocks tomorrow</p>
                  <p className="mt-0.5 text-[10px] leading-5 text-ink-faint">
                    Recovery is reported the day after training, once you know how the
                    muscle group actually feels.
                  </p>
                </div>
              </div>
            )}

            {session && !feedback && !isToday && (
              <p className="mt-3 text-[11px] leading-5 text-ink-muted">
                {pendingForSession
                  ? "Answer the check-in above to record how this session felt."
                  : "No recovery feedback is recorded for this session."}
              </p>
            )}

            {session && feedback && (
              <div className="mt-3 rounded-lg border border-line bg-[#141915] px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-ink">
                    {feedbackLabels[feedback.response]}
                  </span>
                  <span className="text-[10px] tabular-nums text-ink-faint">
                    {formatISODate(feedback.feedback_date, "d MMM yyyy")}
                  </span>
                </div>
                <p className="mt-1 text-[10px] leading-5 text-ink-faint">
                  Linked to {formatISODate(session.workout_date, "d MMM")} ·{" "}
                  {session.entries.length} exercise
                  {session.entries.length === 1 ? "" : "s"}
                </p>
              </div>
            )}

            {otherPending.length > 0 && (
              <button
                type="button"
                onClick={() => changeDate(otherPending[0].workout_date)}
                className="mt-3 flex w-full items-center justify-between gap-2 rounded-lg border border-warning/20 bg-warning/[0.05] px-3 py-2.5 text-left transition hover:border-warning/35"
              >
                <span className="text-[10px] leading-4 text-warning">
                  {otherPending.length} earlier {group.name.toLowerCase()} check-in
                  {otherPending.length === 1 ? "" : "s"} waiting
                </span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-warning" />
              </button>
            )}

            <p className="mt-3 border-t border-line/70 pt-2.5 text-[10px] leading-5 text-ink-faint">
              Each session has its own check-in. Feedback never carries over from another
              day.
            </p>
          </section>

          <ProgressionSummary progression={progression} />

          <section className="app-card p-4" aria-labelledby="recent-group-heading">
            <div className="flex items-center justify-between gap-2">
              <h2 id="recent-group-heading" className="text-sm font-semibold text-ink">
                Recent training days
              </h2>
              <span className="text-[10px] text-ink-faint">{group.name}</span>
            </div>

            {recentSessions.length === 0 ? (
              <p className="mt-3 rounded-lg border border-dashed border-line bg-[#141915] px-3 py-4 text-[10px] leading-5 text-ink-faint">
                No other saved sessions for this group yet. Your history will build here
                one day at a time.
              </p>
            ) : (
              <div className="mt-2 space-y-0.5">
                {recentSessions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeDate(item.workout_date)}
                    className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition hover:bg-white/[0.035]"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line bg-elevated text-ink-faint transition group-hover:text-ink-muted">
                      <CalendarDays className="h-3 w-3" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-medium text-ink">
                        {formatISODate(item.workout_date, "EEE, d MMM yyyy")}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-ink-faint">
                        {item.entries.length} exercise
                        {item.entries.length === 1 ? "" : "s"} ·{" "}
                        {formatNumber(item.total_volume, 0)} kg
                      </span>
                    </span>
                    <span
                      className={cn(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        item.recovery_feedback ? "bg-accent" : "bg-line",
                      )}
                      title={
                        item.recovery_feedback
                          ? "Recovery logged"
                          : "Recovery check-in not logged"
                      }
                    />
                    <ChevronRight className="h-3 w-3 shrink-0 text-ink-faint transition group-hover:text-accent" />
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <AnalyticsModal
        entry={analyticsEntry}
        open={analyticsOpen}
        onClose={() => setAnalyticsOpen(false)}
      />

      <ConfirmDialog
        open={confirmTarget !== null}
        title={
          confirmTarget?.kind === "session"
            ? "Delete this workout session?"
            : "Delete this exercise?"
        }
        description={
          confirmTarget?.kind === "session"
            ? `This permanently removes all ${confirmTarget.session.entries.length} exercises and their sets from ${formatISODate(confirmTarget.session.workout_date, "d MMMM yyyy")}. Your heatmap and analytics will update.`
            : confirmTarget?.kind === "entry"
              ? `This permanently removes ${confirmTarget.entry.exercise.name} and its three sets from ${formatISODate(selectedDate, "d MMMM yyyy")}.`
              : ""
        }
        confirmLabel={
          confirmTarget?.kind === "session" ? "Delete session" : "Delete exercise"
        }
        loading={deleting}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
