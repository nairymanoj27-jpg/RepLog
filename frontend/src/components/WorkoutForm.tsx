import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, Dumbbell, Plus, Save, X } from "lucide-react";
import { SetInput } from "@/components/SetInput";
import { Spinner } from "@/components/LoadingState";
import { ApiError } from "@/lib/api";
import { cn } from "@/lib/cn";
import type { WorkoutEntry } from "@/types";

const setSchema = z.object({
  weight_kg: z
    .string()
    .trim()
    .min(1, "Weight is required")
    .refine((value) => !Number.isNaN(Number(value)), "Enter a valid weight")
    .refine((value) => Number(value) >= 0, "Weight cannot be negative")
    .refine((value) => Number(value) <= 1000, "Weight must be 1000 kg or less"),
  reps: z
    .string()
    .trim()
    .min(1, "Reps are required")
    .refine((value) => Number.isInteger(Number(value)), "Reps must be a whole number")
    .refine((value) => Number(value) >= 1, "Reps must be at least 1")
    .refine((value) => Number(value) <= 1000, "Reps must be 1000 or less"),
});

const workoutSchema = z.object({
  exercise_name: z
    .string()
    .trim()
    .min(1, "Exercise name is required")
    .max(120, "Exercise name is too long"),
  notes: z.string().max(1000, "Notes must be 1000 characters or less"),
  sets: z.tuple([setSchema, setSchema, setSchema]),
});

type FormValues = z.infer<typeof workoutSchema>;

const setFields = [
  { weight: "sets.0.weight_kg", reps: "sets.0.reps" },
  { weight: "sets.1.weight_kg", reps: "sets.1.reps" },
  { weight: "sets.2.weight_kg", reps: "sets.2.reps" },
] as const;

export interface WorkoutFormResult {
  exercise_name: string;
  notes: string | null;
  sets: { set_number: number; weight_kg: number; reps: number }[];
}

function defaults(entry?: WorkoutEntry): FormValues {
  if (entry) {
    return {
      exercise_name: entry.exercise.name,
      notes: entry.notes ?? "",
      sets: [0, 1, 2].map((index) => ({
        weight_kg: String(entry.sets[index]?.weight_kg ?? ""),
        reps: String(entry.sets[index]?.reps ?? ""),
      })) as FormValues["sets"],
    };
  }
  return {
    exercise_name: "",
    notes: "",
    sets: [
      { weight_kg: "", reps: "" },
      { weight_kg: "", reps: "" },
      { weight_kg: "", reps: "" },
    ],
  };
}

export function WorkoutForm({
  mode,
  workoutDate,
  initialEntry,
  suggestions = [],
  limitReached,
  entryCount,
  onSubmit,
  onCancel,
}: {
  mode: "create" | "edit";
  workoutDate: string;
  initialEntry?: WorkoutEntry;
  suggestions?: string[];
  limitReached: boolean;
  entryCount: number;
  onSubmit: (result: WorkoutFormResult) => Promise<void>;
  onCancel?: () => void;
}) {
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(workoutSchema),
    defaultValues: defaults(initialEntry),
    mode: "onSubmit",
  });

  useEffect(() => {
    reset(defaults(initialEntry));
    setFormError(null);
  }, [mode, initialEntry?.id, workoutDate, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  const watchedSets = useWatch({ control, name: "sets" });
  const previewVolume = (watchedSets ?? []).reduce((sum, item) => {
    const weight = Number(item?.weight_kg);
    const reps = Number(item?.reps);
    if (!Number.isFinite(weight) || !Number.isFinite(reps)) return sum;
    if (weight < 0 || reps <= 0) return sum;
    return sum + weight * reps;
  }, 0);

  const submit = handleSubmit(async (values) => {
    setSubmitting(true);
    setFormError(null);
    try {
      await onSubmit({
        exercise_name: values.exercise_name.trim(),
        notes: values.notes.trim() ? values.notes.trim() : null,
        sets: values.sets.map((item, index) => ({
          set_number: index + 1,
          weight_kg: Math.round(Number(item.weight_kg) * 100) / 100,
          reps: Number(item.reps),
        })),
      });
      if (mode === "create") reset(defaults());
    } catch (error) {
      if (error instanceof ApiError) {
        setFormError(
          [error.message, ...error.fieldErrors].filter(Boolean).join(" "),
        );
      } else {
        setFormError(
          error instanceof Error ? error.message : "Could not save the exercise.",
        );
      }
    } finally {
      setSubmitting(false);
    }
  });

  if (mode === "create" && limitReached) {
    return (
      <div className="app-card p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-warning/25 bg-warning/10 text-warning">
            <AlertCircle className="h-4 w-4" />
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">Daily exercise limit reached</h2>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              You have logged all 5 exercises for this muscle group on this date. Edit an
              existing exercise or choose another date.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <section className="app-card p-4 sm:p-5" aria-labelledby="workout-form-heading">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Dumbbell className="h-4 w-4 text-accent" />
            <h2 id="workout-form-heading" className="text-sm font-semibold text-ink">
              {mode === "edit" ? "Edit exercise" : "Log an exercise"}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-5 text-ink-muted">
            {mode === "edit"
              ? "Existing records stay untouched until you save."
              : "Exactly three working sets. Every set is required."}
          </p>
        </div>
        <span className="badge border-line bg-elevated text-ink-muted">
          {entryCount}/5
        </span>
      </div>

      <form className="mt-4 space-y-4" onSubmit={(event) => void submit(event)} noValidate>
        <div>
          <label htmlFor="exercise-name" className="field-label">
            Exercise name
          </label>
          <input
            id="exercise-name"
            type="text"
            list="exercise-suggestions"
            placeholder="e.g. Bench Press"
            autoComplete="off"
            className={cn("input-field", errors.exercise_name && "border-danger/60")}
            {...register("exercise_name")}
          />
          {suggestions.length > 0 && (
            <datalist id="exercise-suggestions">
              {suggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          )}
          {errors.exercise_name && (
            <p className="field-error">{errors.exercise_name.message}</p>
          )}
        </div>

        <div>
          <div className="mb-2 grid grid-cols-[48px_1fr_1fr_64px] gap-2 sm:grid-cols-[56px_1fr_1fr_76px]">
            <span className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">Set</span>
            <span className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">Weight</span>
            <span className="text-[10px] uppercase tracking-[0.08em] text-ink-faint">Reps</span>
            <span className="text-right text-[10px] uppercase tracking-[0.08em] text-ink-faint">
              Volume
            </span>
          </div>
          <div className="space-y-2.5">
            {setFields.map((fields, index) => (
              <SetInput
                key={fields.weight}
                setNumber={index + 1}
                weightRegistration={register(fields.weight)}
                repsRegistration={register(fields.reps)}
                weightError={errors.sets?.[index]?.weight_kg?.message}
                repsError={errors.sets?.[index]?.reps?.message}
                weightValue={watchedSets?.[index]?.weight_kg}
                repsValue={watchedSets?.[index]?.reps}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between rounded-lg border border-line/70 bg-[#141915] px-3 py-2">
            <span className="text-[11px] text-ink-muted">Session exercise volume</span>
            <span className="text-xs font-medium tabular-nums text-ink">
              {previewVolume > 0 ? `${previewVolume.toLocaleString("en-IN")} kg` : "—"}
            </span>
          </div>
        </div>

        <div>
          <label htmlFor="exercise-notes" className="field-label">
            Notes <span className="normal-case tracking-normal text-ink-faint">(optional)</span>
          </label>
          <textarea
            id="exercise-notes"
            rows={2}
            maxLength={1000}
            placeholder="Tempo, setup, how it felt…"
            className={cn("input-field resize-none", errors.notes && "border-danger/60")}
            {...register("notes")}
          />
          {errors.notes && <p className="field-error">{errors.notes.message}</p>}
        </div>

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger/[0.07] px-3 py-2.5 text-xs leading-5 text-danger"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {formError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className="btn-primary flex-1 sm:flex-none" disabled={submitting}>
            {submitting ? (
              <Spinner />
            ) : mode === "edit" ? (
              <Save className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {mode === "edit" ? "Save changes" : "Save exercise"}
          </button>
          {mode === "edit" && onCancel && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onCancel}
              disabled={submitting}
            >
              <X className="h-4 w-4" />
              Cancel
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
