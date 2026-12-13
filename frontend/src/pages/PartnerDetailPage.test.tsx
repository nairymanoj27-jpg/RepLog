import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartnerDetailPage } from "@/pages/PartnerDetailPage";
import { ToastProvider } from "@/contexts/ToastContext";
import { partnerService } from "@/services/partnerService";
import {
  chestGroup,
  makePartnerDetail,
  makeSharedActivity,
} from "@/test/fixtures";

vi.mock("@/services/partnerService", () => ({
  partnerService: {
    getOverview: vi.fn(),
    invite: vi.fn(),
    redeem: vi.fn(),
    accept: vi.fn(),
    reject: vi.fn(),
    cancel: vi.fn(),
    disconnect: vi.fn(),
    getPartner: vi.fn(),
    setComparison: vi.fn(),
    getComparison: vi.fn(),
  },
}));

const getPartner = vi.mocked(partnerService.getPartner);
const setComparison = vi.mocked(partnerService.setComparison);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/partners/partner-1"]}>
      <ToastProvider>
        <Routes>
          <Route path="/partners/:partnerId" element={<PartnerDetailPage />} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("PartnerDetailPage", () => {
  beforeEach(() => {
    getPartner.mockResolvedValue(
      makePartnerDetail({
        recent_activity: [
          makeSharedActivity({
            user_id: "partner-1",
            display_name: "Mira Sharma",
            is_you: false,
            exercise_count: 3,
          }),
          makeSharedActivity({ exercise_count: 2 }),
        ],
      }),
    );
    setComparison.mockResolvedValue({
      you_share: true,
      partner_shares: false,
      enabled: false,
    });
  });

  it("shows a shared calendar and activity without private workout metrics", async () => {
    renderPage();

    expect(
      await screen.findByRole("heading", { name: /Mira Sharma/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Member since 14 Feb 2026/)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Shared training calendar" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Recent shared activity" }),
    ).toBeInTheDocument();

    expect(screen.getAllByText(/Mira Sharma/).length).toBeGreaterThan(0);
    expect(screen.getByText(/3 exercises/)).toBeInTheDocument();
    expect(screen.getByText(/2 exercises/)).toBeInTheDocument();

    const calendarDay = screen.getByRole("button", {
      name: /You: Chest.*Partner: Chest.*Shared: Chest/i,
    });
    expect(calendarDay).toHaveAttribute("aria-pressed", "true");

    // No weight, rep or recovery values are available on the shared view.
    expect(screen.queryByText("82.5")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Exercise names, weights, reps, notes and recovery feedback are never/i),
    ).toBeInTheDocument();
  });

  it("opts in to progress comparison and reloads the selected range", async () => {
    const user = userEvent.setup();
    renderPage();

    const toggle = await screen.findByRole("switch", {
      name: /share my progress/i,
    });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    await user.click(toggle);

    await waitFor(() =>
      expect(setComparison).toHaveBeenCalledWith("partner-1", true),
    );
    expect(await screen.findByText("Progress sharing enabled")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "30 days" }));
    await waitFor(() =>
      expect(getPartner).toHaveBeenLastCalledWith("partner-1", "30d"),
    );
    expect(
      screen.getByRole("link", { name: /comparison settings/i }),
    ).toHaveAttribute("href", "/partners/partner-1/comparison");
  });
});
