import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MuscleGroupPage } from "@/pages/MuscleGroupPage";
import { ToastProvider } from "@/contexts/ToastContext";
import { workoutService } from "@/services/workoutService";
import { progressionService } from "@/services/progressionService";
import { recoveryService } from "@/services/recoveryService";
import {
  benchExercise,
  chestGroup,
  makeEntry,
  makeProgression,
  makeSession,
} from "@/test/fixtures";
import { addDaysISO, todayISO } from "@/lib/dates";
import type { Paginated, WorkoutSession } from "@/types";

vi.mock("@/services/workoutService", () => ({
  workoutService: {
    listGroups: vi.fn(),
    listWorkouts: vi.fn(),
    createEntry: vi.fn(),
    updateEntry: vi.fn(),
    deleteEntry: vi.fn(),
    deleteSession: vi.fn(),
  },
}));

vi.mock("@/services/progressionService", () => ({
  progressionService: {
    getProgression: vi.fn(),
    acknowledge: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock("@/services/recoveryService", () => ({
  recoveryService: {
    getPending: vi.fn(),
    submitFeedback: vi.fn(),
  },
}));

const listGroups = vi.mocked(workoutService.listGroups);
const listWorkouts = vi.mocked(workoutService.listWorkouts);
const getProgression = vi.mocked(progressionService.getProgression);
const getPending = vi.mocked(recoveryService.getPending);

function paginate(items: WorkoutSession[], limit = 30): Paginated<WorkoutSession> {
  return { items, total: items.length, limit, offset: 0 };
}

function renderPage(entry: string) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ToastProvider>
        <Routes>
          <Route path="/groups/:slug" element={<MuscleGroupPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("MuscleGroupPage", () => {
  beforeEach(() => {
    listGroups.mockResolvedValue([chestGroup]);
    getProgression.mockResolvedValue(makeProgression());
    getPending.mockResolvedValue({ items: [], total: 0 });
    listWorkouts.mockResolvedValue(paginate([]));
    vi.mocked(progressionService.acknowledge).mockResolvedValue(makeProgression());
    vi.mocked(progressionService.dismiss).mockResolvedValue(makeProgression());
  });

  it("enforces the five-exercise cap and reloads the selected calendar date", async () => {
    const user = userEvent.setup();
    const today = todayISO();
    const yesterday = addDaysISO(today, -1);
    const previous = addDaysISO(yesterday, -1);
    const names = ["Bench Press", "Incline Press", "Cable Fly", "Push-up", "Dip"];
    const entries = names.map((name, index) =>
      makeEntry({
        id: `entry-${index}`,
        workoutDate: yesterday,
        exercise: { ...benchExercise, id: `exercise-${index}`, name },
      }),
    );
    const session = makeSession({ date: yesterday, entries });

    listWorkouts.mockImplementation(async (query = {}) => {
      if (query.date === yesterday) return paginate([session], 1);
      if (query.date === previous) return paginate([]);
      return paginate([session], query.limit ?? 40);
    });

    renderPage(`/groups/chest?date=${yesterday}`);

    expect(await screen.findByText("Daily exercise limit reached")).toBeInTheDocument();
    expect(screen.getByLabelText("Select workout date")).toHaveValue(yesterday);
    expect(screen.getAllByText(/5\/5/).length).toBeGreaterThan(0);
    for (const name of names) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }

    await user.click(screen.getByRole("button", { name: "Previous day" }));

    await waitFor(() => {
      expect(listWorkouts).toHaveBeenCalledWith(
        expect.objectContaining({ date: previous }),
      );
    });
    expect(await screen.findByRole("button", { name: /save exercise/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Select workout date")).toHaveValue(previous);
    expect(screen.queryByText("Daily exercise limit reached")).not.toBeInTheDocument();
  });

  it("rejects a future date from the URL and falls back to today", async () => {
    const today = todayISO();
    renderPage("/groups/chest?date=2999-01-01");

    expect(await screen.findByText("Log an exercise")).toBeInTheDocument();
    expect(screen.getByLabelText("Select workout date")).toHaveValue(today);
    await waitFor(() => {
      expect(listWorkouts).toHaveBeenCalledWith(expect.objectContaining({ date: today }));
    });
  });
});
