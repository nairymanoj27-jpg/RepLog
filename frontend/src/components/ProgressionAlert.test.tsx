import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProgressionAlert } from "@/components/ProgressionAlert";
import { makeProgression, makeRecommendation } from "@/test/fixtures";
import { todayISO } from "@/lib/dates";

function renderAlert(overrides: Partial<React.ComponentProps<typeof ProgressionAlert>> = {}) {
  const onAcknowledge = vi.fn().mockResolvedValue(undefined);
  const onDismiss = vi.fn().mockResolvedValue(undefined);
  const view = render(
    <ProgressionAlert
      progression={makeProgression({
        review_pending: true,
        consecutive_nothing_count: 3,
        recommendations: [makeRecommendation()],
      })}
      actionLoading={null}
      onAcknowledge={onAcknowledge}
      onDismiss={onDismiss}
      {...overrides}
    />,
  );
  return { ...view, onAcknowledge, onDismiss };
}

describe("ProgressionAlert", () => {
  it("renders a pending review with a performance-backed recommendation", () => {
    renderAlert();

    expect(screen.getByText("Progression review ready")).toBeInTheDocument();
    expect(screen.getByText("Increase supported")).toBeInTheDocument();
    expect(screen.getByText("Suggested 82.5 kg")).toBeInTheDocument();
    expect(screen.getByText(/All three sets reached 10\+ reps/)).toBeInTheDocument();
    expect(screen.getAllByText(/80 kg × 10/)).toHaveLength(3);
    expect(
      screen.getByRole("button", { name: /acknowledge review/i }),
    ).toBeInTheDocument();
  });

  it("requires an explicit acknowledge or dismiss action", async () => {
    const user = userEvent.setup();
    const { onAcknowledge, onDismiss } = renderAlert();

    await user.click(screen.getByRole("button", { name: /acknowledge review/i }));
    await waitFor(() => expect(onAcknowledge).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));
  });

  it("disables actions while a review action is in flight", () => {
    renderAlert({ actionLoading: "acknowledge" });

    expect(screen.getByRole("button", { name: /acknowledge review/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /dismiss/i })).toBeDisabled();
  });

  it("shows the pain pause and preserves review history", async () => {
    const user = userEvent.setup();
    renderAlert({
      progression: makeProgression({
        review_pending: true,
        consecutive_nothing_count: 4,
        suppressed: true,
        suppression_reason:
          "You reported pain. Progression is paused for this muscle group.",
        recommendations: [makeRecommendation({ status: "paused", suggested_weight: null })],
        history: [
          {
            id: "event-1",
            event_type: "triggered",
            created_at: `${todayISO()}T08:00:00+05:30`,
            payload: null,
          },
          {
            id: "event-2",
            event_type: "acknowledged",
            created_at: `${todayISO()}T09:00:00+05:30`,
            payload: null,
          },
        ],
      }),
    });

    expect(screen.getByText("Progression is paused")).toBeInTheDocument();
    expect(
      screen.getByText("You reported pain. Progression is paused for this muscle group."),
    ).toBeInTheDocument();
    expect(screen.getByText("Paused for pain")).toBeInTheDocument();
    expect(screen.getByText("4 no-soreness check-ins")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /review history/i }));

    expect(screen.getByText("Review triggered")).toBeInTheDocument();
    expect(screen.getByText("Review acknowledged")).toBeInTheDocument();
  });

  it("renders nothing when no review is pending", () => {
    const { container } = render(
      <ProgressionAlert
        progression={makeProgression({ review_pending: false })}
        actionLoading={null}
        onAcknowledge={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
