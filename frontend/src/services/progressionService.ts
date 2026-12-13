import { apiRequest } from "@/lib/api";
import type { Progression } from "@/types";

export const progressionService = {
  getProgression: (groupId: string) =>
    apiRequest<Progression>(`/progression/${groupId}`),

  acknowledge: (groupId: string) =>
    apiRequest<Progression>(`/progression/${groupId}/acknowledge`, {
      method: "POST",
    }),

  dismiss: (groupId: string, reason?: string) =>
    apiRequest<Progression>(`/progression/${groupId}/dismiss`, {
      method: "POST",
      body: reason ? { reason } : {},
    }),
};
