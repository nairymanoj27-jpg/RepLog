import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarDays, Dumbbell, Sparkles } from "lucide-react";
import { groupMeta } from "@/lib/muscleGroups";
import { relativeDayLabel } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { MuscleGroupCardData } from "@/types";

export function MuscleGroupCard({ card }: { card: MuscleGroupCardData }) {
  const meta = groupMeta(card.muscle_group.slug);
  const Icon = meta.icon;

  return (
    <Link
      to={`/groups/${card.muscle_group.slug}`}
      className="group relative flex flex-col rounded-card border border-line bg-card p-4 shadow-card transition duration-200 ease-calm hover:-translate-y-0.5 hover:border-accent/35 hover:bg-[#1b221e] sm:p-5"
      aria-label={`Open ${card.muscle_group.name} training`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent/15 bg-accent/[0.07] text-accent">
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">{card.muscle_group.name}</h3>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.1em] text-ink-faint">
              {card.recent_activity ? "Active this week" : "Ready when you are"}
            </p>
          </div>
        </div>
        <ArrowUpRight className="h-4 w-4 text-ink-faint transition group-hover:text-accent" />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line/70 pt-3">
        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
          <CalendarDays className="h-3 w-3 text-ink-faint" />
          {relativeDayLabel(card.last_workout_date)}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
          <Dumbbell className="h-3 w-3 text-ink-faint" />
          {card.exercise_count} exercise{card.exercise_count === 1 ? "" : "s"}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {Array.from({ length: 7 }).map((_, index) => (
            <span
              key={index}
              className={cn(
                "h-1 flex-1 rounded-full",
                card.recent_activity ? "bg-accent/50" : "bg-line",
              )}
            />
          ))}
        </div>
        {card.pending_review && (
          <span className="badge border-warning/30 bg-warning/10 text-warning">
            <Sparkles className="h-3 w-3" />
            Review
          </span>
        )}
        {!card.pending_review && card.sessions_last_7_days > 0 && (
          <span className="text-[10px] font-medium text-accent">
            {card.sessions_last_7_days} session
            {card.sessions_last_7_days === 1 ? "" : "s"} / 7d
          </span>
        )}
      </div>
    </Link>
  );
}
