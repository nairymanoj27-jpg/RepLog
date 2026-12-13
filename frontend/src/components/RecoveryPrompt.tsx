import { useState } from "react";
import {
  AlertTriangle,
  CircleSlash,
  Meh,
  Smile,
  type LucideIcon,
} from "lucide-react";
import { recoveryService } from "@/services/recoveryService";
import { useToast } from "@/contexts/ToastContext";
import { formatISODate } from "@/lib/dates";
import { groupMeta } from "@/lib/muscleGroups";
import { cn } from "@/lib/cn";
import type { FeedbackResponse, PendingRecovery } from "@/types";

const options: {
  value: FeedbackResponse;
  label: string;
  hint: string;
  icon: LucideIcon;
  tone: string;
}[] = [
  {
    value: "painful",
    label: "Painful",
    hint: "Sharp, joint or limiting pain",
    icon: AlertTriangle,
    tone: "hover:border-danger/50 hover:bg-danger/[0.08]",
  },
  {
    value: "moderate",
    label: "Moderate",
    hint: "Noticeable soreness",
    icon: Meh,
    tone: "hover:border-warning/50 hover:bg-warning/[0.07]",
  },
  {
    value: "feels_good",
    label: "Feels good",
    hint: "Sore but recovering well",
    icon: Smile,
    tone: "hover:border-accent/50 hover:bg-accent/[0.06]",
  },
  {
    value: "nothing",
    label: "Doesn't feel anything",
    hint: "No soreness at all",
    icon: CircleSlash,
    tone: "hover:border-accent/40 hover:bg-accent/[0.04]",
  },
];

export function RecoveryPrompt({
  prompt,
  onResolved,
  onSafetyWarning,
}: {
  prompt: PendingRecovery;
  onResolved: (sessionId: string) => void;
  onSafetyWarning: (warning: string) => void;
}) {
  const { toast } = useToast();
  const [submitting, setSubmitting] = useState<FeedbackResponse | null>(null);
  const meta = groupMeta(prompt.muscle_group.slug);
  const Icon = meta.icon;

  const submit = async (response: FeedbackResponse) => {
    if (submitting) return;
    setSubmitting(response);
    try {
      const feedback = await recoveryService.submitFeedback(prompt.session_id, response);
      if (feedback.safety_warning) {
        onSafetyWarning(feedback.safety_warning);
        toast({
          title: "Recovery saved — take care",
          description: "Pain pauses progression for this muscle group.",
          variant: "error",
        });
      } else {
        toast({
          title: "Recovery check-in saved",
          description: `${prompt.muscle_group.name} · ${formatISODate(prompt.workout_date)}`,
          variant: "success",
        });
      }
      onResolved(prompt.session_id);
    } catch (error) {
      toast({
        title: "Could not save feedback",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
      setSubmitting(null);
    }
  };

  return (
    <article className="app-card border-warning/20 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-warning/25 bg-warning/10 text-warning">
            <Icon className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-ink">
                {prompt.muscle_group.name} recovery
              </h3>
              <span className="badge border-warning/25 bg-warning/10 text-warning">
                {prompt.days_since_workout === 1
                  ? "Due today"
                  : `${prompt.days_since_workout} days overdue`}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              {formatISODate(prompt.workout_date, "EEE, d MMM")} ·{" "}
              {prompt.exercise_count} exercise{prompt.exercise_count === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 text-sm text-ink">
        {prompt.question}{" "}
        <span className="text-ink-muted">({prompt.muscle_group.name.toLowerCase()})</span>
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {options.map((option) => {
          const OptionIcon = option.icon;
          const isSubmitting = submitting === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={submitting !== null}
              onClick={() => void submit(option.value)}
              className={cn(
                "flex min-h-[68px] flex-col items-start gap-1 rounded-xl border border-line bg-[#141915] p-3 text-left transition duration-200 ease-calm disabled:cursor-wait disabled:opacity-60",
                option.tone,
              )}
            >
              <div className="flex w-full items-center justify-between">
                <OptionIcon className="h-3.5 w-3.5 text-ink-muted" />
                {isSubmitting && (
                  <span className="h-3 w-3 animate-spin rounded-full border border-accent/40 border-t-accent" />
                )}
              </div>
              <span className="text-xs font-medium leading-4 text-ink">{option.label}</span>
              <span className="text-[10px] leading-4 text-ink-faint">{option.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[10px] leading-5 text-ink-faint">
        Each muscle group has its own check-in. Feedback is linked to the specific saved
        session above.
      </p>
    </article>
  );
}
