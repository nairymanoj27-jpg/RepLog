export interface User {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface MuscleGroup {
  id: string;
  slug: string;
  name: string;
}

export type FeedbackResponse = "painful" | "moderate" | "feels_good" | "nothing";

export interface WorkoutSet {
  id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  volume: number;
}

export interface ExerciseBrief {
  id: string;
  name: string;
  target_reps: number;
}

export interface WorkoutEntry {
  id: string;
  session_id: string;
  workout_date: string;
  muscle_group: MuscleGroup;
  exercise: ExerciseBrief;
  notes: string | null;
  sets: WorkoutSet[];
  total_volume: number;
  created_at: string;
}

export interface RecoveryBrief {
  id: string;
  response: FeedbackResponse;
  feedback_date: string;
}

export interface WorkoutSession {
  id: string;
  muscle_group: MuscleGroup;
  workout_date: string;
  entries: WorkoutEntry[];
  total_volume: number;
  recovery_feedback: RecoveryBrief | null;
  created_at: string;
}

export interface SessionSummary {
  id: string;
  muscle_group: MuscleGroup;
  workout_date: string;
  entry_count: number;
  total_volume: number;
  created_at: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface HeatmapDay {
  date: string;
  count: number;
  volume: number;
  exercise_count: number;
  muscle_groups: string[];
}

export interface Heatmap {
  start_date: string;
  end_date: string;
  days: HeatmapDay[];
  max_count: number;
  total_active_days: number;
}

export interface HeaderStats {
  display_name: string;
  today: string;
  current_streak: number;
  total_workout_days: number;
  total_exercises: number;
}

export interface MuscleGroupCardData {
  muscle_group: MuscleGroup;
  last_workout_date: string | null;
  exercise_count: number;
  sessions_last_7_days: number;
  recent_activity: boolean;
  pending_review: boolean;
}

export interface PendingRecovery {
  session_id: string;
  muscle_group: MuscleGroup;
  workout_date: string;
  feedback_date_due: string;
  days_since_workout: number;
  exercise_count: number;
  question: string;
}

export interface Feedback {
  id: string;
  session_id: string;
  muscle_group: MuscleGroup;
  workout_date: string;
  feedback_date: string;
  response: FeedbackResponse;
  created_at: string;
  safety_warning: string | null;
}

export interface PersonalRecord {
  exercise_id: string;
  exercise_name: string;
  muscle_group: MuscleGroup;
  weight_kg: number;
  reps: number;
  date: string;
  is_all_time_record: boolean;
}

export interface DashboardStatistics {
  sessions_this_week: number;
  workout_days_this_month: number;
  total_exercises: number;
  total_sessions: number;
  total_workout_days: number;
  most_trained_group: MuscleGroup | null;
  most_trained_group_sessions: number;
  recent_personal_records: PersonalRecord[];
  week_start: string;
  month_start: string;
}

export interface RecentSession {
  id: string;
  muscle_group: MuscleGroup;
  workout_date: string;
  entry_count: number;
  total_volume: number;
  created_at: string;
}

export interface Dashboard {
  user: User;
  header: HeaderStats;
  muscle_groups: MuscleGroupCardData[];
  pending_recovery: PendingRecovery[];
  statistics: DashboardStatistics;
  heatmap: Heatmap;
  recent_sessions: RecentSession[];
}

export interface WeightRepsPoint {
  date: string;
  entry_id: string;
  set_number: number;
  weight_kg: number;
  reps: number;
}

export interface WeeklyProgressionPoint {
  date: string;
  week_start: string;
  week_label: string;
  max_weight: number;
  total_volume: number;
  top_set_weight: number;
  top_set_reps: number;
}

export interface BestSet {
  weight_kg: number;
  reps: number;
  date: string;
  set_number: number;
}

export interface AnalyticsSummary {
  total_volume: number;
  highest_weight: number;
  highest_reps: number;
  best_set: BestSet | null;
  sessions_count: number;
  personal_record_weight: number;
  personal_record_date: string | null;
  latest_performed_date: string | null;
  volume_change_pct: number | null;
  total_sets: number;
}

export type AnalyticsRange = "7d" | "30d" | "3m" | "all";

export interface ExerciseAnalytics {
  entry_id: string;
  exercise_id: string;
  exercise_name: string;
  muscle_group: MuscleGroup;
  range: AnalyticsRange;
  summary: AnalyticsSummary;
  weight_reps: WeightRepsPoint[];
  weekly: WeeklyProgressionPoint[];
}

export type ProgressionStatus =
  | "increase"
  | "maintain"
  | "insufficient_data"
  | "paused";

export interface ProgressionRecommendation {
  exercise_id: string;
  exercise_name: string;
  status: ProgressionStatus;
  current_weight: number | null;
  suggested_weight: number | null;
  target_reps: number;
  reason: string;
  last_performed_date: string | null;
  last_sets: string[];
}

export interface ProgressionEvent {
  id: string;
  event_type: string;
  created_at: string;
  payload: Record<string, unknown> | null;
}

export interface Progression {
  muscle_group: MuscleGroup;
  review_pending: boolean;
  consecutive_nothing_count: number;
  review_triggered_at: string | null;
  last_reviewed_at: string | null;
  suppressed: boolean;
  suppression_reason: string | null;
  recommendations: ProgressionRecommendation[];
  history: ProgressionEvent[];
}

export interface PartnerProfile {
  id: string;
  display_name: string;
  member_since: string;
}

export interface PartnerSummary {
  id: string;
  display_name: string;
  member_since: string;
  connected_since: string;
  you_share_comparison: boolean;
  partner_shares_comparison: boolean;
  comparison_enabled: boolean;
}

export interface Invitation {
  id: string;
  code: string;
  status: string;
  inviter: PartnerProfile;
  invitee: PartnerProfile;
  expires_at: string;
  created_at: string;
  responded_at: string | null;
}

export interface PartnersOverview {
  partners: PartnerSummary[];
  incoming_invitations: Invitation[];
  outgoing_invitations: Invitation[];
}

export interface SharedActivityItem {
  date: string;
  user_id: string;
  display_name: string;
  is_you: boolean;
  muscle_group: MuscleGroup;
  exercise_count: number;
}

export interface SharedCalendarDay {
  date: string;
  you: MuscleGroup[];
  partner: MuscleGroup[];
  shared: MuscleGroup[];
}

export interface ComparisonSharingState {
  you_share: boolean;
  partner_shares: boolean;
  enabled: boolean;
}

export interface PartnerDetail {
  partner: PartnerProfile;
  connected_since: string;
  sharing: ComparisonSharingState;
  window_days: number;
  start_date: string;
  end_date: string;
  shared_muscle_groups: MuscleGroup[];
  co_training_days: SharedCalendarDay[];
  calendar: SharedCalendarDay[];
  recent_activity: SharedActivityItem[];
}

export interface ComparisonPoint {
  date: string;
  top_weight: number;
  top_reps: number;
  volume: number;
}

export interface ExerciseComparisonSide {
  sessions: number;
  latest_top_weight: number;
  first_top_weight: number;
  weight_change: number;
  total_volume: number;
  target_reps: number;
  series: ComparisonPoint[];
}

export interface ExerciseComparison {
  exercise_name: string;
  muscle_group: MuscleGroup;
  you: ExerciseComparisonSide;
  partner: ExerciseComparisonSide;
}

export interface ComparisonTotals {
  sessions: number;
  active_days: number;
  total_volume: number;
  consistency_pct: number;
  current_streak: number;
}

export interface ComparisonWeek {
  week_start: string;
  week_label: string;
  you_sessions: number;
  partner_sessions: number;
  you_active_days: number;
  partner_active_days: number;
  you_volume: number;
  partner_volume: number;
}

export interface PartnerComparison {
  enabled: boolean;
  sharing: ComparisonSharingState;
  partner: PartnerProfile;
  window_days: number;
  start_date: string;
  end_date: string;
  you_totals: ComparisonTotals | null;
  partner_totals: ComparisonTotals | null;
  weekly: ComparisonWeek[];
  common_exercises: ExerciseComparison[];
}

export type PartnerRange = "30d" | "90d" | "365d";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: {
    fields?: { field: string; message: string; type: string }[];
    [key: string]: unknown;
  } | null;
}
