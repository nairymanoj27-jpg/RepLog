import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkoutForm } from "@/components/WorkoutForm";
import { makeEntry } from "@/test/fixtures";
import { todayISO } from "@/lib/dates";

function renderCreate(overrides: Partial<React.ComponentProps<typeof WorkoutForm>> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <WorkoutForm
      mode="create"
      workoutDate={todayISO()}
      limitReached={false}
      entryCount={0}
      onSubmit={onSubmit}
      {...overrides}
    />,
  );
  return { onSubmit };
}

describe("WorkoutForm", () => {
  it("requires an exercise name and exactly three valid sets", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderCreate();

    expect(screen.getAllByLabelText(/weight in kilograms/i)).toHaveLength(3);
    expect(screen.getAllByLabelText(/repetitions/i)).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: /save exercise/i }));

    expect(await screen.findByText("Exercise name is required")).toBeInTheDocument();
    expect(screen.getAllByText("Weight is required")).toHaveLength(3);
    expect(screen.getAllByText("Reps are required")).toHaveLength(3);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("rejects zero reps before enabling a save", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderCreate();

    await user.type(screen.getByLabelText("Exercise name"), "Bench Press");
    for (let set = 1; set <= 3; set += 1) {
      await user.type(screen.getByLabelText(`Set ${set} weight in kilograms`), "60");
      await user.type(screen.getByLabelText(`Set ${set} repetitions`), "0");
    }

    await user.click(screen.getByRole("button", { name: /save exercise/i }));

    expect(await screen.findAllByText("Reps must be at least 1")).toHaveLength(3);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("submits trimmed values as numbers for all three sets", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderCreate();

    await user.type(screen.getByLabelText("Exercise name"), "  Bench Press  ");
    const sets = [
      { weight: "60", reps: "10" },
      { weight: "62.5", reps: "9" },
      { weight: "65", reps: "8" },
    ];
    for (let index = 0; index < sets.length; index += 1) {
      await user.type(
        screen.getByLabelText(`Set ${index + 1} weight in kilograms`),
        sets[index].weight,
      );
      await user.type(
        screen.getByLabelText(`Set ${index + 1} repetitions`),
        sets[index].reps,
      );
    }
    await user.type(screen.getByLabelText(/Notes/i), "Paused reps on the last set.");

    await user.click(screen.getByRole("button", { name: /save exercise/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit).toHaveBeenCalledWith({
      exercise_name: "Bench Press",
      notes: "Paused reps on the last set.",
      sets: [
        { set_number: 1, weight_kg: 60, reps: 10 },
        { set_number: 2, weight_kg: 62.5, reps: 9 },
        { set_number: 3, weight_kg: 65, reps: 8 },
      ],
    });
  });

  it("shows the daily limit instead of a create form at five exercises", () => {
    renderCreate({ limitReached: true, entryCount: 5 });

    expect(screen.getByText("Daily exercise limit reached")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /save exercise/i })).not.toBeInTheDocument();
  });

  it("prefills edit mode and lets the user cancel without saving", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const entry = makeEntry({
      exercise: { id: "exercise-9", name: "Incline Press", target_reps: 8 },
      sets: [
        { id: "s1", set_number: 1, weight_kg: 70, reps: 8, volume: 560 },
        { id: "s2", set_number: 2, weight_kg: 70, reps: 8, volume: 560 },
        { id: "s3", set_number: 3, weight_kg: 70, reps: 7, volume: 490 },
      ],
    });

    render(
      <WorkoutForm
        mode="edit"
        workoutDate={entry.workout_date}
        initialEntry={entry}
        limitReached
        entryCount={5}
        onSubmit={onSubmit}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText("Edit exercise")).toBeInTheDocument();
    expect(screen.getByLabelText("Exercise name")).toHaveValue("Incline Press");
    expect(screen.getByLabelText("Set 1 weight in kilograms")).toHaveValue(70);
    expect(screen.getByLabelText("Set 3 repetitions")).toHaveValue(7);

    await user.click(screen.getByRole("button", { name: /cancel/i }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
