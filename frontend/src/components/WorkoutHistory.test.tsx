import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { WorkoutHistory } from "@/components/WorkoutHistory";
import { makeEntry, makeSession } from "@/test/fixtures";
import { todayISO } from "@/lib/dates";

function renderHistory(overrides: Partial<React.ComponentProps<typeof WorkoutHistory>> = {}) {
  return render(
    <WorkoutHistory
      session={null}
      loading={false}
      onEdit={vi.fn()}
      onDeleteEntry={vi.fn()}
      onAnalytics={vi.fn()}
      onDeleteSession={vi.fn()}
      {...overrides}
    />,
  );
}

describe("WorkoutHistory", () => {
  it("shows an honest empty state when nothing is saved", () => {
    renderHistory();

    expect(screen.getByText("No exercises logged yet")).toBeInTheDocument();
    expect(
      screen.getByText(/Saved sessions power your heatmap and analytics/i),
    ).toBeInTheDocument();
  });

  it("renders saved sets and sends edit, analytics and delete actions", async () => {
    const user = userEvent.setup();
    const entry = makeEntry();
    const session = makeSession({ entries: [entry], date: todayISO() });
    const onEdit = vi.fn();
    const onDeleteEntry = vi.fn();
    const onAnalytics = vi.fn();
    const onDeleteSession = vi.fn();

    renderHistory({
      session,
      onEdit,
      onDeleteEntry,
      onAnalytics,
      onDeleteSession,
    });

    expect(screen.getByRole("heading", { name: "Logged exercises" })).toBeInTheDocument();
    expect(screen.getAllByText("Bench Press").length).toBeGreaterThan(0);
    expect(screen.getByText(/1\/5/)).toBeInTheDocument();
    expect(screen.getAllByText(/80 kg/).length).toBeGreaterThanOrEqual(3);

    await user.click(screen.getByRole("button", { name: /analytics for bench press/i }));
    expect(onAnalytics).toHaveBeenCalledWith(entry);

    await user.click(screen.getByRole("button", { name: /edit bench press/i }));
    expect(onEdit).toHaveBeenCalledWith(entry);

    await user.click(screen.getByRole("button", { name: /delete bench press/i }));
    expect(onDeleteEntry).toHaveBeenCalledWith(entry);

    await user.click(screen.getByRole("button", { name: /delete session/i }));
    expect(onDeleteSession).toHaveBeenCalledWith(session);
  });
});
