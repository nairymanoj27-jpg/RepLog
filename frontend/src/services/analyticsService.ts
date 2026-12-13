import { apiRequest } from "@/lib/api";
import type { AnalyticsRange, ExerciseAnalytics } from "@/types";

export const analyticsService = {
  getAnalytics: (entryId: string, range: AnalyticsRange = "all") =>
    apiRequest<ExerciseAnalytics>(`/analytics/${entryId}?range=${range}`),
};
