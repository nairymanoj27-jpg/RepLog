import { BarChart3, Pencil, Trash2 } from "lucide-react";
import { formatNumber } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { WorkoutEntry } from "@/types";

export function ExerciseCard({
  entry,
  onEdit,
  onDelete,
  onAnalytics,
}: {
  entry: WorkoutEntry;
  onEdit: (entry: WorkoutEntry) => void;
  onDelete: (entry: WorkoutEntry) => void;
  onAnalytics: (entry: WorkoutEntry) => void;
}) {
  const maxSetVolume = Math.max(...entry.sets.map((item) => item.volume), 1);

  return (
    <article className="rounded-xl border border-line bg-[#151b17] p-3.5 transition hover:border-[#38433c] sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-ink">{entry.exercise.name}</h3>
          <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-ink-faint">
            Target {entry.exercise.target_reps} reps · 3 sets
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onAnalytics(entry)}
            className="btn-icon"
            aria-label={`Analytics for ${entry.exercise.name}`}
            title="Exercise analytics"
          >
            <BarChart3 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(entry)}
            className="btn-icon"
            aria-label={`Edit ${entry.exercise.name}`}
            title="Edit exercise"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry)}
            className="btn-icon hover:!border-danger/30 hover:!bg-danger/10 hover:!text-danger"
            aria-label={`Delete ${entry.exercise.name}`}
            title="Delete exercise"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        {entry.sets.map((workoutSet) => (
          <div
            key={workoutSet.id}
            className="grid grid-cols-[52px_1fr_auto] items-center gap-2 rounded-md bg-white/[0.018] px-2.5 py-1.5"
          >
            <span className="text-[10px] font-medium uppercase tracking-[0.06em] text-ink-faint">
              Set {workoutSet.set_number}
            </span>
            <div className="flex min-w-0 items-center gap-2">
              <span className="text-xs tabular-nums text-ink">
                {formatNumber(workoutSet.weight_kg, 2)} kg
              </span>
              <span className="text-[10px] text-ink-faint">×</span>
              <span className="text-xs tabular-nums text-ink">
                {workoutSet.reps} rep{workoutSet.reps === 1 ? "" : "s"}
              </span>
              <div className="hidden h-1 flex-1 overflow-hidden rounded-full bg-line sm:block">
                <div
                  className={cn("h-full rounded-full bg-accent/45")}
                  style={{ width: `${Math.max(6, (workoutSet.volume / maxSetVolume) * 100)}%` }}
                />
              </div>
            </div>
            <span className="text-[10px] tabular-nums text-ink-muted">
              {formatNumber(workoutSet.volume, 0)} kg
            </span>
          </div>
        ))}
      </div>

      {entry.notes && (
        <p className="mt-2.5 rounded-md border border-line/60 bg-[#121714] px-2.5 py-2 text-[11px] leading-5 text-ink-muted">
          {entry.notes}
        </p>
      )}

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-line/60 pt-2.5">
        <span className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">
          Total volume
        </span>
        <span className="text-xs font-semibold tabular-nums text-accent">
          {formatNumber(entry.total_volume, 0)} kg
        </span>
      </div>
    </article>
  );
}
