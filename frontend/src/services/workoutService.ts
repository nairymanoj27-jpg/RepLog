import { apiRequest } from "@/lib/api";
import type {
  MuscleGroup,
  Paginated,
  WorkoutEntry,
  WorkoutSession,
} from "@/types";

export interface SetPayload {
  set_number: number;
  weight_kg: number;
  reps: number;
}

export interface EntryPayload {
  muscle_group_id: string;
  workout_date: string;
  exercise_name: string;
  notes?: string | null;
  sets: SetPayload[];
}

export interface EntryUpdatePayload {
  exercise_name?: string;
  notes?: string | null;
  sets: SetPayload[];
}

export interface WorkoutQuery {
  muscle_group_id?: string;
  date?: string;
  from_date?: string;
  to_date?: string;
  limit?: number;
  offset?: number;
}

function toQueryString(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const text = query.toString();
  return text ? `?${text}` : "";
}

export const workoutService = {
  listGroups: () => apiRequest<MuscleGroup[]>("/muscle-groups"),

  listWorkouts: (query: WorkoutQuery = {}) =>
    apiRequest<Paginated<WorkoutSession>>(
      `/workouts${toQueryString({
        muscle_group_id: query.muscle_group_id,
        date: query.date,
        from_date: query.from_date,
        to_date: query.to_date,
        limit: query.limit ?? 30,
        offset: query.offset,
      })}`,
    ),

  getWorkout: (sessionId: string) =>
    apiRequest<WorkoutSession>(`/workouts/${sessionId}`),

  createEntry: (payload: EntryPayload) =>
    apiRequest<WorkoutEntry>("/workout-entries", {
      method: "POST",
      body: payload,
    }),

  updateEntry: (entryId: string, payload: EntryUpdatePayload) =>
    apiRequest<WorkoutEntry>(`/workout-entries/${entryId}`, {
      method: "PUT",
      body: payload,
    }),

  deleteEntry: (entryId: string) =>
    apiRequest<null>(`/workout-entries/${entryId}`, { method: "DELETE" }),

  deleteSession: (sessionId: string) =>
    apiRequest<null>(`/workouts/${sessionId}`, { method: "DELETE" }),
};
