import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CircleHelp,
  History,
  Minus,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import { Spinner } from "@/components/LoadingState";
import { formatISODate, formatNumber } from "@/lib/dates";
import { cn } from "@/lib/cn";
import type { Progression, ProgressionStatus } from "@/types";

const statusMeta: Record<
  ProgressionStatus,
  { label: string; icon: typeof TrendingUp; className: string }
> = {
  increase: {
    label: "Increase supported",
    icon: TrendingUp,
    className: "border-accent/25 bg-accent/10 text-accent",
  },
  maintain: {
    label: "Keep building",
    icon: Minus,
    className: "border-line bg-elevated text-ink-muted",
  },
  insufficient_data: {
    label: "Need more data",
    icon: CircleHelp,
    className: "border-line bg-elevated text-ink-muted",
  },
  paused: {
    label: "Paused for pain",
    icon: ShieldAlert,
    className: "border-danger/25 bg-danger/10 text-danger",
  },
};

const eventLabels: Record<string, string> = {
  triggered: "Review triggered",
  acknowledged: "Review acknowledged",
  dismissed: "Review dismissed",
};

export function ProgressionAlert({
  progression,
  onAcknowledge,
  onDismiss,
  actionLoading,
}: {
  progression: Progression;
  onAcknowledge: () => Promise<void>;
  onDismiss: () => Promise<void>;
  actionLoading: "acknowledge" | "dismiss" | null;
}) {
  const [showHistory, setShowHistory] = useState(false);

  if (!progression.review_pending) return null;

  return (
    <section
      className="rounded-card border border-accent/25 bg-[linear-gradient(180deg,rgba(53,208,127,0.07),rgba(25,31,28,0.9)_35%)] p-4 shadow-glow sm:p-5"
      aria-labelledby="progression-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="progression-heading" className="text-sm font-semibold text-ink">
                Progression review ready
              </h2>
              <span className="badge border-accent/20 bg-accent/[0.08] text-accent">
                {progression.consecutive_nothing_count} no-soreness check-ins
              </span>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-ink-muted">
              {progression.muscle_group.name} has three consecutive “doesn’t feel anything”
              check-ins. Each exercise is evaluated on its own recent sets — soreness alone
              is never enough to increase weight.
            </p>
          </div>
        </div>
      </div>

      {progression.suppressed && progression.suppression_reason && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-danger/30 bg-danger/[0.07] px-3.5 py-3 text-xs leading-5 text-[#f0b6b6]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
          <div>
            <p className="font-medium text-danger">Progression is paused</p>
            <p className="mt-0.5">{progression.suppression_reason}</p>
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {progression.recommendations.length === 0 && (
          <p className="rounded-xl border border-line bg-[#141915] px-3.5 py-3 text-xs text-ink-muted">
            There are no exercises with enough history to evaluate yet. Log this group
            again after recovery.
          </p>
        )}
        {progression.recommendations.map((recommendation) => {
          const meta = statusMeta[recommendation.status];
          const StatusIcon = meta.icon;
          return (
            <div
              key={recommendation.exercise_id}
              className="rounded-xl border border-line bg-[#141915]/90 p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-ink">
                  {recommendation.exercise_name}
                </h3>
                <span className={cn("badge", meta.className)}>
                  <StatusIcon className="h-3 w-3" />
                  {meta.label}
                </span>
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-2">
                <span className="text-xs text-ink-muted">
                  Current {formatNumber(recommendation.current_weight ?? 0, 2)} kg
                </span>
                {recommendation.suggested_weight !== null && (
                  <>
                    <ArrowRight className="h-3 w-3 text-ink-faint" />
                    <span className="text-sm font-semibold text-accent">
                      Suggested {formatNumber(recommendation.suggested_weight, 2)} kg
                    </span>
                  </>
                )}
                <span className="text-[10px] text-ink-faint">
                  Target {recommendation.target_reps} reps
                </span>
              </div>

              <p className="mt-1.5 text-[11px] leading-5 text-ink-muted">
                {recommendation.reason}
              </p>

              {recommendation.last_sets.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {recommendation.last_sets.map((setLabel, index) => (
                    <span
                      key={index}
                      className="rounded-md border border-line/70 bg-[#101512] px-2 py-1 text-[10px] tabular-nums text-ink-faint"
                    >
                      Set {index + 1} · {setLabel}
                    </span>
                  ))}
                  {recommendation.last_performed_date && (
                    <span className="px-1 py-1 text-[10px] text-ink-faint">
                      {formatISODate(recommendation.last_performed_date, "d MMM")}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-col gap-2 border-t border-line/70 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-md text-[10px] leading-5 text-ink-faint">
          Suggestions never change stored weights. Acknowledging closes this review and
          preserves it in your history.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary min-h-9 px-3 text-xs"
            onClick={() => void onDismiss()}
            disabled={actionLoading !== null}
          >
            {actionLoading === "dismiss" ? <Spinner /> : <X className="h-3.5 w-3.5" />}
            Dismiss
          </button>
          <button
            type="button"
            className="btn-primary min-h-9 px-3 text-xs"
            onClick={() => void onAcknowledge()}
            disabled={actionLoading !== null}
          >
            {actionLoading === "acknowledge" ? <Spinner /> : <Check className="h-3.5 w-3.5" />}
            Acknowledge review
          </button>
        </div>
      </div>

      <button
        type="button"
        className="mt-3 flex items-center gap-1.5 text-[10px] text-ink-faint transition hover:text-ink-muted"
        onClick={() => setShowHistory((value) => !value)}
        aria-expanded={showHistory}
      >
        <History className="h-3 w-3" />
        {showHistory ? "Hide review history" : `Review history (${progression.history.length})`}
      </button>
      {showHistory && (
        <div className="mt-2 space-y-1.5 rounded-lg border border-line bg-[#121714] p-2.5">
          {progression.history.length === 0 ? (
            <p className="text-[10px] text-ink-faint">No review events yet.</p>
          ) : (
            progression.history.map((event) => (
              <div
                key={event.id}
                className="flex items-center justify-between gap-3 text-[10px] text-ink-muted"
              >
                <span>{eventLabels[event.event_type] ?? event.event_type}</span>
                <span className="tabular-nums text-ink-faint">
                  {new Date(event.created_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
