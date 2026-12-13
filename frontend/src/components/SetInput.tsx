import type { UseFormRegisterReturn } from "react-hook-form";
import { formatNumber } from "@/lib/dates";
import { cn } from "@/lib/cn";

export function SetInput({
  setNumber,
  weightRegistration,
  repsRegistration,
  weightError,
  repsError,
  weightValue,
  repsValue,
}: {
  setNumber: number;
  weightRegistration: UseFormRegisterReturn;
  repsRegistration: UseFormRegisterReturn;
  weightError?: string;
  repsError?: string;
  weightValue?: string;
  repsValue?: string;
}) {
  const weight = Number(weightValue);
  const reps = Number(repsValue);
  const volume =
    Number.isFinite(weight) && weight >= 0 && Number.isFinite(reps) && reps > 0
      ? weight * reps
      : 0;

  return (
    <div className="grid grid-cols-[48px_1fr_1fr_64px] items-start gap-2 sm:grid-cols-[56px_1fr_1fr_76px]">
      <div className="flex h-10 items-center">
        <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-muted">
          Set {setNumber}
        </span>
      </div>
      <div>
        <label className="sr-only" htmlFor={`set-${setNumber}-weight`}>
          Set {setNumber} weight in kilograms
        </label>
        <div className="relative">
          <input
            id={`set-${setNumber}-weight`}
            type="number"
            inputMode="decimal"
            step="0.5"
            min="0"
            max="1000"
            placeholder="0"
            className={cn("input-field h-10 pr-8 tabular-nums", weightError && "border-danger/60")}
            {...weightRegistration}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-ink-faint">
            kg
          </span>
        </div>
        {weightError && <p className="field-error">{weightError}</p>}
      </div>
      <div>
        <label className="sr-only" htmlFor={`set-${setNumber}-reps`}>
          Set {setNumber} repetitions
        </label>
        <div className="relative">
          <input
            id={`set-${setNumber}-reps`}
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            max="1000"
            placeholder="0"
            className={cn("input-field h-10 pr-10 tabular-nums", repsError && "border-danger/60")}
            {...repsRegistration}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-ink-faint">
            reps
          </span>
        </div>
        {repsError && <p className="field-error">{repsError}</p>}
      </div>
      <div className="flex h-10 items-center justify-end">
        <span className="text-[11px] tabular-nums text-ink-faint">
          {volume > 0 ? `${formatNumber(volume, 0)}` : "—"}
        </span>
      </div>
    </div>
  );
}
