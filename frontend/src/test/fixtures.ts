import type {
  ComparisonWeek,
  ExerciseBrief,
  ExerciseComparison,
  FeedbackResponse,
  Invitation,
  MuscleGroup,
  PartnerComparison,
  PartnerDetail,
  PartnerProfile,
  PartnersOverview,
  PartnerSummary,
  PendingRecovery,
  Progression,
  ProgressionRecommendation,
  RecoveryBrief,
  SharedActivityItem,
  SharedCalendarDay,
  WorkoutEntry,
  WorkoutSession,
  WorkoutSet,
} from "@/types";
import { addDaysISO, todayISO } from "@/lib/dates";

export const chestGroup: MuscleGroup = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "chest",
  name: "Chest",
};

export const backGroup: MuscleGroup = {
  id: "22222222-2222-4222-8222-222222222222",
  slug: "back",
  name: "Back",
};

export const benchExercise: ExerciseBrief = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Bench Press",
  target_reps: 10,
};

export function makeSet(
  setNumber: number,
  weightKg: number,
  reps: number,
  id = `set-${setNumber}`,
): WorkoutSet {
  return {
    id,
    set_number: setNumber,
    weight_kg: weightKg,
    reps,
    volume: Math.round(weightKg * reps * 100) / 100,
  };
}

export function makeEntry(
  overrides: Partial<WorkoutEntry> & {
    workoutDate?: string;
    id?: string;
    sets?: WorkoutSet[];
  } = {},
): WorkoutEntry {
  const date = overrides.workoutDate ?? todayISO();
  const id = overrides.id ?? "entry-1";
  const sets =
    overrides.sets ??
    [makeSet(1, 80, 10, `${id}-s1`), makeSet(2, 80, 9, `${id}-s2`), makeSet(3, 80, 8, `${id}-s3`)];
  const total = sets.reduce((sum, item) => sum + item.volume, 0);

  return {
    id,
    session_id: overrides.session_id ?? "session-1",
    workout_date: date,
    muscle_group: overrides.muscle_group ?? chestGroup,
    exercise: overrides.exercise ?? benchExercise,
    notes: overrides.notes ?? null,
    sets,
    total_volume: Math.round(total * 100) / 100,
    created_at: `${date}T10:00:00+05:30`,
    ...overrides,
  };
}

export function makeSession(
  overrides: Partial<WorkoutSession> & {
    date?: string;
    entries?: WorkoutEntry[];
    feedback?: FeedbackResponse | null;
  } = {},
): WorkoutSession {
  const date = overrides.date ?? todayISO();
  const entries = overrides.entries ?? [makeEntry({ workoutDate: date })];
  const feedback: RecoveryBrief | null =
    overrides.feedback === undefined || overrides.feedback === null
      ? null
      : {
          id: "feedback-1",
          response: overrides.feedback,
          feedback_date: addDaysISO(date, 1),
        };

  return {
    id: overrides.id ?? "session-1",
    muscle_group: overrides.muscle_group ?? chestGroup,
    workout_date: date,
    entries,
    total_volume: Math.round(entries.reduce((sum, entry) => sum + entry.total_volume, 0) * 100) / 100,
    recovery_feedback: feedback,
    created_at: `${date}T10:00:00+05:30`,
    ...overrides,
  };
}

export function makeRecommendation(
  overrides: Partial<ProgressionRecommendation> = {},
): ProgressionRecommendation {
  return {
    exercise_id: benchExercise.id,
    exercise_name: benchExercise.name,
    status: "increase",
    current_weight: 80,
    suggested_weight: 82.5,
    target_reps: 10,
    reason:
      "All three sets reached 10+ reps in each of your last two sessions at 80 kg. A small increase is supported.",
    last_performed_date: todayISO(),
    last_sets: ["80 kg × 10", "80 kg × 10", "80 kg × 10"],
    ...overrides,
  };
}

export function makeProgression(overrides: Partial<Progression> = {}): Progression {
  return {
    muscle_group: chestGroup,
    review_pending: false,
    consecutive_nothing_count: 0,
    review_triggered_at: null,
    last_reviewed_at: null,
    suppressed: false,
    suppression_reason: null,
    recommendations: [],
    history: [],
    ...overrides,
  };
}

export const partnerProfile: PartnerProfile = {
  id: "partner-1",
  display_name: "Mira Sharma",
  member_since: "2026-02-14",
};

export function makePartnerSummary(
  overrides: Partial<PartnerSummary> = {},
): PartnerSummary {
  return {
    id: partnerProfile.id,
    display_name: partnerProfile.display_name,
    member_since: partnerProfile.member_since,
    connected_since: `${todayISO()}T09:00:00+05:30`,
    you_share_comparison: false,
    partner_shares_comparison: false,
    comparison_enabled: false,
    ...overrides,
  };
}

export function makeInvitation(overrides: Partial<Invitation> = {}): Invitation {
  return {
    id: "invitation-1",
    code: "RPLG-ABCD-EFGH-JKLM-NPQR",
    status: "pending",
    inviter: partnerProfile,
    invitee: {
      id: "user-me",
      display_name: "Aarav Mehta",
      member_since: "2026-01-01",
    },
    expires_at: `${addDaysISO(todayISO(), 7)}T09:00:00+05:30`,
    created_at: `${todayISO()}T09:00:00+05:30`,
    responded_at: null,
    ...overrides,
  };
}

export function makePartnerOverview(
  overrides: Partial<PartnersOverview> = {},
): PartnersOverview {
  return {
    partners: [makePartnerSummary()],
    incoming_invitations: [],
    outgoing_invitations: [],
    ...overrides,
  };
}

export function makeSharedCalendarDay(
  overrides: Partial<SharedCalendarDay> = {},
): SharedCalendarDay {
  return {
    date: todayISO(),
    you: [chestGroup],
    partner: [chestGroup],
    shared: [chestGroup],
    ...overrides,
  };
}

export function makeSharedActivity(
  overrides: Partial<SharedActivityItem> = {},
): SharedActivityItem {
  return {
    date: todayISO(),
    user_id: "user-me",
    display_name: "Aarav Mehta",
    is_you: true,
    muscle_group: chestGroup,
    exercise_count: 2,
    ...overrides,
  };
}

export function makePartnerDetail(
  overrides: Partial<PartnerDetail> = {},
): PartnerDetail {
  const day = makeSharedCalendarDay();
  return {
    partner: partnerProfile,
    connected_since: `${todayISO()}T09:00:00+05:30`,
    sharing: {
      you_share: false,
      partner_shares: false,
      enabled: false,
    },
    window_days: 90,
    start_date: addDaysISO(todayISO(), -89),
    end_date: todayISO(),
    shared_muscle_groups: [chestGroup],
    co_training_days: [day],
    calendar: [day],
    recent_activity: [makeSharedActivity()],
    ...overrides,
  };
}

export function makeComparisonWeek(
  overrides: Partial<ComparisonWeek> = {},
): ComparisonWeek {
  return {
    week_start: addDaysISO(todayISO(), -6),
    week_label: "W1",
    you_sessions: 3,
    partner_sessions: 2,
    you_active_days: 3,
    partner_active_days: 2,
    you_volume: 4500,
    partner_volume: 3200,
    ...overrides,
  };
}

export function makeExerciseComparison(
  overrides: Partial<ExerciseComparison> = {},
): ExerciseComparison {
  return {
    exercise_name: "Bench Press",
    muscle_group: chestGroup,
    you: {
      sessions: 2,
      latest_top_weight: 82.5,
      first_top_weight: 80,
      weight_change: 2.5,
      total_volume: 4500,
      target_reps: 10,
      series: [
        { date: addDaysISO(todayISO(), -7), top_weight: 80, top_reps: 10, volume: 2400 },
        { date: todayISO(), top_weight: 82.5, top_reps: 8, volume: 2100 },
      ],
    },
    partner: {
      sessions: 2,
      latest_top_weight: 72.5,
      first_top_weight: 70,
      weight_change: 2.5,
      total_volume: 3900,
      target_reps: 10,
      series: [
        { date: addDaysISO(todayISO(), -5), top_weight: 70, top_reps: 10, volume: 2000 },
        { date: todayISO(), top_weight: 72.5, top_reps: 9, volume: 1900 },
      ],
    },
    ...overrides,
  };
}

export function makePartnerComparison(
  overrides: Partial<PartnerComparison> = {},
): PartnerComparison {
  return {
    enabled: true,
    sharing: {
      you_share: true,
      partner_shares: true,
      enabled: true,
    },
    partner: partnerProfile,
    window_days: 90,
    start_date: addDaysISO(todayISO(), -89),
    end_date: todayISO(),
    you_totals: {
      sessions: 12,
      active_days: 11,
      total_volume: 48000,
      consistency_pct: 12.2,
      current_streak: 3,
    },
    partner_totals: {
      sessions: 9,
      active_days: 8,
      total_volume: 36500,
      consistency_pct: 8.9,
      current_streak: 1,
    },
    weekly: [
      makeComparisonWeek({ week_start: addDaysISO(todayISO(), -13), week_label: "W1" }),
      makeComparisonWeek({ week_start: addDaysISO(todayISO(), -6), week_label: "W2" }),
    ],
    common_exercises: [makeExerciseComparison()],
    ...overrides,
  };
}

export function makePending(
  overrides: Partial<PendingRecovery> = {},
): PendingRecovery {
  const date = overrides.workout_date ?? addDaysISO(todayISO(), -1);
  return {
    session_id: overrides.session_id ?? "session-1",
    muscle_group: overrides.muscle_group ?? chestGroup,
    workout_date: date,
    feedback_date_due: addDaysISO(date, 1),
    days_since_workout: 1,
    exercise_count: 1,
    question: "How did your previous workout feel?",
    ...overrides,
  };
}
