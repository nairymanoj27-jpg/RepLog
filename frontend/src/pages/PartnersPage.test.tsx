import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PartnersPage } from "@/pages/PartnersPage";
import { ToastProvider } from "@/contexts/ToastContext";
import { partnerService } from "@/services/partnerService";
import {
  makeInvitation,
  makePartnerOverview,
  makePartnerSummary,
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

const getOverview = vi.mocked(partnerService.getOverview);
const invite = vi.mocked(partnerService.invite);
const accept = vi.mocked(partnerService.accept);

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <PartnersPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe("PartnersPage", () => {
  beforeEach(() => {
    getOverview.mockResolvedValue(makePartnerOverview());
  });

  it("shows connected partners, pending invitations and private comparison state", async () => {
    getOverview.mockResolvedValue(
      makePartnerOverview({
        partners: [
          makePartnerSummary({
            comparison_enabled: true,
            you_share_comparison: true,
            partner_shares_comparison: true,
          }),
        ],
        incoming_invitations: [
          makeInvitation({
            id: "incoming-1",
            inviter: {
              id: "inviter-1",
              display_name: "Rohan Rao",
              member_since: "2026-03-01",
            },
          }),
        ],
        outgoing_invitations: [
          makeInvitation({
            id: "outgoing-1",
            invitee: {
              id: "invitee-1",
              display_name: "Neha Iyer",
              member_since: "2026-04-01",
            },
          }),
        ],
      }),
    );

    renderPage();

    expect(await screen.findByText("Mira Sharma")).toBeInTheDocument();
    expect(screen.getByText("Mutual comparison")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /shared activity/i })).toHaveAttribute(
      "href",
      "/partners/partner-1",
    );
    expect(
      screen.getByRole("link", { name: /compare progress/i }),
    ).toHaveAttribute("href", "/partners/partner-1/comparison");

    expect(screen.getByText("Rohan Rao")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accept" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decline" })).toBeInTheDocument();

    expect(screen.getByText("Neha Iyer")).toBeInTheDocument();
    expect(
      screen.getByText("RPLG-ABCD-EFGH-JKLM-NPQR"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy invitation code" }),
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Weights, reps, notes and recovery feedback stay private/i),
    ).toBeInTheDocument();
  });

  it("accepts an invitation and reloads the partner overview", async () => {
    const user = userEvent.setup();
    const invitation = makeInvitation({ id: "incoming-1" });
    getOverview
      .mockResolvedValueOnce(
        makePartnerOverview({
          partners: [],
          incoming_invitations: [invitation],
        }),
      )
      .mockResolvedValue(makePartnerOverview());
    accept.mockResolvedValue({
      partner: makePartnerSummary(),
      message: "Training partner connected.",
    });

    renderPage();

    await user.click(await screen.findByRole("button", { name: "Accept" }));

    await waitFor(() => expect(accept).toHaveBeenCalledWith("incoming-1"));
    expect(
      await screen.findByText(/You and Mira Sharma are training partners/i),
    ).toBeInTheDocument();
    await waitFor(() => expect(getOverview).toHaveBeenCalledTimes(2));
  });

  it("creates an invitation and exposes the one-time code", async () => {
    const user = userEvent.setup();
    getOverview.mockResolvedValue(makePartnerOverview({ partners: [] }));
    invite.mockResolvedValue(
      makeInvitation({
        invitee: {
          id: "invitee-1",
          display_name: "Neha Iyer",
          member_since: "2026-04-01",
        },
      }),
    );

    renderPage();

    await user.click(
      await screen.findByRole("button", { name: /invite your first partner/i }),
    );
    await user.type(screen.getByLabelText(/partner's email/i), "neha@example.com");
    await user.click(screen.getByRole("button", { name: /create invitation/i }));

    await waitFor(() =>
      expect(invite).toHaveBeenCalledWith("neha@example.com"),
    );
    expect(await screen.findByText("Invitation ready")).toBeInTheDocument();
    expect(screen.getByText("Neha Iyer")).toBeInTheDocument();
    expect(screen.getByText("RPLG-ABCD-EFGH-JKLM-NPQR")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy invitation code" }),
    ).toBeInTheDocument();
  });
});
