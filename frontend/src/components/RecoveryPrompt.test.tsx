import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecoveryPrompt } from "@/components/RecoveryPrompt";
import { ToastProvider } from "@/contexts/ToastContext";
import { recoveryService } from "@/services/recoveryService";
import { makePending } from "@/test/fixtures";
import type { Feedback } from "@/types";

vi.mock("@/services/recoveryService", () => ({
  recoveryService: {
    submitFeedback: vi.fn(),
  },
}));

const submitFeedback = vi.mocked(recoveryService.submitFeedback);

function feedback(overrides: Partial<Feedback> = {}): Feedback {
  const prompt = makePending();
  return {
    id: "feedback-1",
    session_id: prompt.session_id,
    muscle_group: prompt.muscle_group,
    workout_date: prompt.workout_date,
    feedback_date: prompt.feedback_date_due,
    response: "feels_good",
    created_at: `${prompt.feedback_date_due}T09:30:00+05:30`,
    safety_warning: null,
    ...overrides,
  };
}

function renderPrompt(overrides: Partial<React.ComponentProps<typeof RecoveryPrompt>> = {}) {
  const onResolved = vi.fn();
  const onSafetyWarning = vi.fn();
  render(
    <ToastProvider>
      <RecoveryPrompt
        prompt={makePending()}
        onResolved={onResolved}
        onSafetyWarning={onSafetyWarning}
        {...overrides}
      />
    </ToastProvider>,
  );
  return { onResolved, onSafetyWarning };
}

describe("RecoveryPrompt", () => {
  beforeEach(() => {
    submitFeedback.mockReset();
  });

  it("submits feedback for the exact session and resolves the prompt", async () => {
    const user = userEvent.setup();
    submitFeedback.mockResolvedValue(feedback());
    const { onResolved, onSafetyWarning } = renderPrompt();

    expect(screen.getByText("Chest recovery")).toBeInTheDocument();
    expect(
      screen.getByText("How did your previous workout feel?"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /feels good/i }));

    await waitFor(() => {
      expect(submitFeedback).toHaveBeenCalledWith("session-1", "feels_good");
      expect(onResolved).toHaveBeenCalledWith("session-1");
    });
    expect(onSafetyWarning).not.toHaveBeenCalled();
    expect(await screen.findByText("Recovery check-in saved")).toBeInTheDocument();
  });

  it("surfaces a safety warning for painful feedback", async () => {
    const user = userEvent.setup();
    submitFeedback.mockResolvedValue(
      feedback({
        response: "painful",
        safety_warning: "Do not increase weight for this muscle group.",
      }),
    );
    const { onResolved, onSafetyWarning } = renderPrompt();

    await user.click(screen.getByRole("button", { name: /painful/i }));

    await waitFor(() => {
      expect(submitFeedback).toHaveBeenCalledWith("session-1", "painful");
      expect(onSafetyWarning).toHaveBeenCalledWith(
        "Do not increase weight for this muscle group.",
      );
      expect(onResolved).toHaveBeenCalledWith("session-1");
    });
    expect(await screen.findByText("Recovery saved — take care")).toBeInTheDocument();
  });

  it("keeps the prompt available when saving fails", async () => {
    const user = userEvent.setup();
    submitFeedback.mockRejectedValue(new Error("Feedback already submitted"));
    const { onResolved } = renderPrompt();

    await user.click(screen.getByRole("button", { name: /moderate/i }));

    await waitFor(() => {
      expect(submitFeedback).toHaveBeenCalledWith("session-1", "moderate");
    });
    expect(await screen.findByText("Could not save feedback")).toBeInTheDocument();
    expect(screen.getByText("Feedback already submitted")).toBeInTheDocument();
    expect(onResolved).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /moderate/i })).toBeEnabled();
  });
});
