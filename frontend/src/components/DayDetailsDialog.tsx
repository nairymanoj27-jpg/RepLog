import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Dumbbell } from "lucide-react";
import { Modal } from "@/components/Modal";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { InlineLoading } from "@/components/LoadingState";
import { workoutService } from "@/services/workoutService";
import { useApi } from "@/lib/useApi";
import { formatISODate, formatNumber } from "@/lib/dates";
import { groupMeta } from "@/lib/muscleGroups";
import type { WorkoutSession } from "@/types";

function SessionBlock({ session }: { session: WorkoutSession }) {
  const meta = groupMeta(session.muscle_group.slug);
  const Icon = meta.icon;
  return (
    <div className="rounded-xl border border-line bg-[#141915] p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-accent/15 bg-accent/[0.07] text-accent">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-xs font-semibold text-ink">{session.muscle_group.name}</p>
            <p className="text-[10px] text-ink-faint">
              {session.entries.length} exercise{session.entries.length === 1 ? "" : "s"} ·{" "}
              {formatNumber(session.total_volume, 0)} kg
            </p>
          </div>
        </div>
        <Link
          to={`/groups/${session.muscle_group.slug}?date=${session.workout_date}`}
          className="btn-ghost min-h-8 px-2 text-[11px]"
        >
          Open
          <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="mt-3 space-y-1.5">
        {session.entries.map((entry) => (
          <div
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-line/60 bg-[#101512] px-2.5 py-2"
          >
            <span className="text-[11px] font-medium text-ink">{entry.exercise.name}</span>
            <span className="text-[10px] tabular-nums text-ink-muted">
              {entry.sets
                .map((item) => `${formatNumber(item.weight_kg, 2)}×${item.reps}`)
                .join(" · ")}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DayDetailsDialog({
  date,
  open,
  onClose,
}: {
  date: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { data, loading, error, reload } = useApi(
    () =>
      date
        ? workoutService.listWorkouts({ date, limit: 50 })
        : Promise.reject(new Error("No date selected")),
    [date, open],
    open && Boolean(date),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={date ? formatISODate(date, "EEEE, d MMMM yyyy") : "Workout day"}
      description="Saved sessions for this calendar day in Asia/Kolkata."
      size="lg"
    >
      {loading && <InlineLoading label="Loading this day's sessions" />}
      {error && !loading && <ErrorState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && (
        <div className="space-y-3">
          {data.items.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No workout saved"
              description="This day has no completed workout sessions. Opening a page or starting a form never counts as training."
            />
          ) : (
            <>
              <div className="flex items-center gap-2 text-[11px] text-ink-muted">
                <Dumbbell className="h-3.5 w-3.5 text-accent" />
                {data.total} session{data.total === 1 ? "" : "s"} ·{" "}
                {data.items.reduce((sum, item) => sum + item.entries.length, 0)} exercises
              </div>
              {data.items.map((session) => (
                <SessionBlock key={session.id} session={session} />
              ))}
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
