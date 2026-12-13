import { apiRequest } from "@/lib/api";
import type { Dashboard, Heatmap } from "@/types";

export const dashboardService = {
  getDashboard: () => apiRequest<Dashboard>("/dashboard"),
  getHeatmap: () => apiRequest<Heatmap>("/dashboard/heatmap"),
};
