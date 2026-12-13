import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Heatmap } from "@/components/Heatmap";
import { heatLevel } from "@/components/HeatmapCell";
import { addDaysISO, formatISODate, todayISO } from "@/lib/dates";
import type { Heatmap as HeatmapData } from "@/types";

function heatmap(overrides: Partial<HeatmapData> = {}): HeatmapData {
  const end = todayISO();
  const start = addDaysISO(end, -20);
  return {
    start_date: start,
    end_date: end,
    days: [],
    max_count: 0,
    total_active_days: 0,
    ...overrides,
  };
}

describe("Heatmap", () => {
  it("renders saved activity levels and opens the selected calendar day", async () => {
    const user = userEvent.setup();
    const day = addDaysISO(todayISO(), -2);
    const onSelectDay = vi.fn();
    const data = heatmap({
      days: [
        {
          date: day,
          count: 1,
          volume: 2400,
          exercise_count: 3,
          muscle_groups: ["Chest"],
        },
      ],
      max_count: 1,
      total_active_days: 1,
    });

    render(<Heatmap data={data} onSelectDay={onSelectDay} />);

    expect(
      screen.getByRole("grid", { name: /workout contribution heatmap/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("active day")).toBeInTheDocument();

    const cell = screen.getByRole("button", {
      name: new RegExp(formatISODate(day, "d MMM yyyy")),
    });
    expect(cell).toHaveAttribute("data-level", "3");
    expect(cell).toHaveAttribute(
      "aria-label",
      `${formatISODate(day, "d MMM yyyy")}. 1 workout, 3 exercises, Chest.`,
    );

    await user.click(cell);

    expect(onSelectDay).toHaveBeenCalledWith(day);
    expect(screen.getByText(/1 workout/)).toBeInTheDocument();
    expect(screen.getByText(/Chest/)).toBeInTheDocument();
  });

  it("supports keyboard movement between heatmap cells", async () => {
    const user = userEvent.setup();
    const start = addDaysISO(todayISO(), -10);
    const end = todayISO();
    render(
      <Heatmap
        data={heatmap({ start_date: start, end_date: end })}
        onSelectDay={vi.fn()}
      />,
    );

    const grid = screen.getByRole("grid", { name: /workout contribution heatmap/i });
    const cells = screen.getAllByRole("button");
    await act(async () => {
      cells[0].focus();
    });
    expect(grid).toContainElement(document.activeElement as HTMLElement);

    const initialLabel = (document.activeElement as HTMLElement).getAttribute("aria-label");
    await user.keyboard("{ArrowRight}");
    await waitFor(() => {
      expect((document.activeElement as HTMLElement).getAttribute("aria-label")).not.toBe(
        initialLabel,
      );
    });
  });

  it("explains an empty heatmap without inventing data", () => {
    render(<Heatmap data={heatmap()} onSelectDay={vi.fn()} />);

    expect(screen.getByText(/No workout recorded/i)).toBeInTheDocument();
    expect(screen.getByText("active days")).toBeInTheDocument();
    expect(
      screen.getByText(/Saved training over the last 12 months/i),
    ).toBeInTheDocument();
  });

  it("maps the number of exercises to the five heat levels", () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 4, 4, 4]);
  });
});
