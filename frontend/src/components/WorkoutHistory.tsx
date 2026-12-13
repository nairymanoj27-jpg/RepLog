import { CalendarDays, Dumbbell, Trash2 } from "lucide-react";
import { ExerciseCard } from "@/components/ExerciseCard";
import { EmptyState } from "@/components/EmptyState";
import { CardSkeleton } from "@/components/LoadingState";
import { formatISODate, formatNumber } from "@/lib/dates";
import type { WorkoutEntry, WorkoutSession } from "@/types";

export function WorkoutHistory({
  session,
  loading,
  onEdit,
  onDeleteEntry,
  onAnalytics,
  onDeleteSession,
}: {
  session: WorkoutSession | null;
  loading: boolean;
  onEdit: (entry: WorkoutEntry) => void;
  onDeleteEntry: (entry: WorkoutEntry) => void;
  onAnalytics: (entry: WorkoutEntry) => void;
  onDeleteSession: (session: WorkoutSession) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
        <CardSkeleton rows={4} />
      </div>
    );
  }

  if (!session || session.entries.length === 0) {
    return (
      <EmptyState
        icon={Dumbbell}
        title="No exercises logged yet"
        description="Add an exercise with its three sets and it will appear here. Saved sessions power your heatmap and analytics."
      />
    );
  }

  return (
    <section className="app-card overflow-hidden" aria-labelledby="history-heading">
      <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-accent" />
            <h2 id="history-heading" className="text-sm font-semibold text-ink">
              Logged exercises
            </h2>
            <span className="badge border-line bg-elevated text-ink-muted">
              {session.entries.length}/5
            </span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {formatISODate(session.workout_date, "EEEE, d MMM yyyy")} ·{" "}
            {formatNumber(session.total_volume, 0)} kg total volume
          </p>
        </div>
        <div className="flex items-center gap-2">
          {session.recovery_feedback && (
            <span className="badge border-accent/20 bg-accent/[0.07] text-accent">
              Recovery logged
            </span>
          )}
          <button
            type="button"
            className="btn-ghost min-h-9 px-2.5 text-xs hover:!text-danger"
            onClick={() => onDeleteSession(session)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete session
          </button>
        </div>
      </div>

      <div className="space-y-2.5 p-3 sm:p-4">
        {session.entries.map((entry) => (
          <ExerciseCard
            key={entry.id}
            entry={entry}
            onEdit={onEdit}
            onDelete={onDeleteEntry}
            onAnalytics={onAnalytics}
          />
        ))}
      </div>
    </section>
  );
}
