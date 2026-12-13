import { apiRequest } from "@/lib/api";
import type { Feedback, FeedbackResponse, PendingRecovery } from "@/types";

export const recoveryService = {
  getPending: () =>
    apiRequest<{ items: PendingRecovery[]; total: number }>("/recovery/pending"),

  submitFeedback: (sessionId: string, response: FeedbackResponse) =>
    apiRequest<Feedback>("/recovery/feedback", {
      method: "POST",
      body: { session_id: sessionId, response },
    }),

  getHistory: (limit = 20, offset = 0) =>
    apiRequest<{ items: Feedback[]; total: number; limit: number; offset: number }>(
      `/recovery/history?limit=${limit}&offset=${offset}`,
    ),
};
