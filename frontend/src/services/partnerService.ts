import { apiRequest } from "@/lib/api";
import type {
  ComparisonSharingState,
  Invitation,
  PartnerComparison,
  PartnerDetail,
  PartnersOverview,
  PartnerRange,
} from "@/types";

const WINDOW_DAYS: Record<PartnerRange, number> = {
  "30d": 30,
  "90d": 90,
  "365d": 365,
};

export function partnerWindowDays(range: PartnerRange): number {
  return WINDOW_DAYS[range];
}

export const partnerService = {
  getOverview: () => apiRequest<PartnersOverview>("/partners"),

  invite: (email: string) =>
    apiRequest<Invitation>("/partners/invitations", {
      method: "POST",
      body: { email },
    }),

  redeem: (code: string) =>
    apiRequest<{ partner: PartnersOverview["partners"][number]; message: string }>(
      "/partners/invitations/redeem",
      { method: "POST", body: { code } },
    ),

  accept: (invitationId: string) =>
    apiRequest<{ partner: PartnersOverview["partners"][number]; message: string }>(
      `/partners/invitations/${invitationId}/accept`,
      { method: "POST" },
    ),

  reject: (invitationId: string) =>
    apiRequest<null>(`/partners/invitations/${invitationId}/reject`, {
      method: "POST",
    }),

  cancel: (invitationId: string) =>
    apiRequest<null>(`/partners/invitations/${invitationId}`, {
      method: "DELETE",
    }),

  disconnect: (partnerId: string) =>
    apiRequest<null>(`/partners/${partnerId}`, { method: "DELETE" }),

  getPartner: (partnerId: string, range: PartnerRange = "90d") =>
    apiRequest<PartnerDetail>(
      `/partners/${partnerId}?days=${partnerWindowDays(range)}`,
    ),

  setComparison: (partnerId: string, enabled: boolean) =>
    apiRequest<ComparisonSharingState>(`/partners/${partnerId}/comparison`, {
      method: "PUT",
      body: { enabled },
    }),

  getComparison: (partnerId: string, range: PartnerRange = "90d") =>
    apiRequest<PartnerComparison>(
      `/partners/${partnerId}/comparison?days=${partnerWindowDays(range)}`,
    ),
};
