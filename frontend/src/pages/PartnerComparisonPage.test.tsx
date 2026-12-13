import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartnerComparisonPage } from "@/pages/PartnerComparisonPage";
import { ToastProvider } from "@/contexts/ToastContext";
import { partnerService } from "@/services/partnerService";
import { makePartnerComparison } from "@/test/fixtures";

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

const getComparison = vi.mocked(partnerService.getComparison);
const setComparison = vi.mocked(partnerService.setComparison);

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/partners/partner-1/comparison"]}>
      <ToastProvider>
        <Routes>
          <Route
            path="/partners/:partnerId/comparison"
            element={<PartnerComparisonPage />}
          />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("PartnerComparisonPage", () => {
  beforeEach(() => {
    getComparison.mockResolvedValue(makePartnerComparison());
    setComparison.mockResolvedValue({
      you_share: false,
      partner_shares: true,
      enabled: false,
    });
  });

  it("keeps metrics hidden until both partners opt in", async () => {
    const user = userEvent.setup();
    const locked = makePartnerComparison({
      enabled: false,
      sharing: {
        you_share: false,
        partner_shares: false,
        enabled: false,
      },
      you_totals: null,
      partner_totals: null,
      weekly: [],
      common_exercises: [],
    });
    getComparison
      .mockResolvedValueOnce(locked)
      .mockResolvedValueOnce({
        ...locked,
        sharing: {
          you_share: true,
          partner_shares: false,
          enabled: false,
        },
      });
    setComparison.mockResolvedValue({
      you_share: true,
      partner_shares: false,
      enabled: false,
    });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Comparison is locked" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Not shared")).toHaveLength(2);
    expect(screen.queryByText("Training totals")).not.toBeInTheDocument();
    expect(screen.queryByText("Bench Press")).not.toBeInTheDocument();
    expect(screen.queryByText("82.5 kg")).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Share my progress" }),
    );

    await waitFor(() =>
      expect(setComparison).toHaveBeenCalledWith("partner-1", true),
    );
    expect(
      await screen.findByText(
        /Mira Sharma must also opt in before comparison data appears/i,
      ),
    ).toBeInTheDocument();
  });

  it("shows totals, weekly activity and only exact matching exercises", async () => {
    renderPage();

    expect(
      await screen.findByText("Mutual comparison active"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Training totals" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Weekly workout activity" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Matching exercises" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Bench Press" })).toBeInTheDocument();
    expect(screen.getByText("Chest")).toBeInTheDocument();
    expect(screen.getAllByText("82.5 kg").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+2.5 kg").length).toBeGreaterThan(0);
    expect(screen.getByText("48,000 kg")).toBeInTheDocument();
    expect(screen.getByText("36,500 kg")).toBeInTheDocument();
    expect(screen.getByText("12.2%")).toBeInTheDocument();
    expect(screen.getByText("8.9%")).toBeInTheDocument();
  });

  it("does not compare different exercises when no names match", async () => {
    getComparison.mockResolvedValue(
      makePartnerComparison({ common_exercises: [] }),
    );

    renderPage();

    expect(
      await screen.findByText("No matching exercises in this window"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Different exercises are never treated as equivalent/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Bench Press" })).not.toBeInTheDocument();
  });

  it("revokes comparison access", async () => {
    const user = userEvent.setup();
    getComparison
      .mockResolvedValueOnce(makePartnerComparison())
      .mockResolvedValue(
        makePartnerComparison({
          enabled: false,
          sharing: {
            you_share: false,
            partner_shares: true,
            enabled: false,
          },
          you_totals: null,
          partner_totals: null,
          weekly: [],
          common_exercises: [],
        }),
      );

    renderPage();

    await user.click(
      await screen.findByRole("button", { name: /revoke progress sharing/i }),
    );

    await waitFor(() =>
      expect(setComparison).toHaveBeenCalledWith("partner-1", false),
    );
    expect(
      await screen.findByRole("heading", { name: "Comparison is locked" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Mutual comparison active")).not.toBeInTheDocument();
  });
});
