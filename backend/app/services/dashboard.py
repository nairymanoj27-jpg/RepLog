from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import (
    MuscleGroup,
    ProgressionState,
    User,
    WorkoutEntry,
    WorkoutSession,
)
from app.schemas.dashboard import (
    DashboardOut,
    DashboardStatistics,
    HeaderStats,
    HeatmapDay,
    HeatmapOut,
    MuscleGroupCard,
    PersonalRecord,
    RecentSession,
)
from app.serializers import (
    group_brief,
    round2,
    session_summary,
    user_out,
)
from app.services.muscle_groups import list_groups
from app.services.recovery import pending_recovery
from app.services.workouts import user_sessions
from app.timeutils import month_start, today_local, week_start

HEATMAP_DAYS = 365


def _session_dates(sessions: list[WorkoutSession]) -> set[date]:
    return {session.workout_date for session in sessions}


def current_streak(active_dates: set[date], today: date) -> int:
    if not active_dates:
        return 0
    cursor = today if today in active_dates else today - timedelta(days=1)
    streak = 0
    while cursor in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _aggregate_sessions(sessions: list[WorkoutSession]) -> list[tuple[WorkoutSession, int, Decimal]]:
    aggregates = []
    for session in sessions:
        volume = sum(
            (
                Decimal(str(item.weight_kg)) * item.reps
                for entry in session.entries
                for item in entry.sets
            ),
            Decimal(0),
        )
        aggregates.append((session, len(session.entries), volume))
    return aggregates


def build_heatmap(sessions: list[WorkoutSession], today: date) -> HeatmapOut:
    start = today - timedelta(days=HEATMAP_DAYS - 1)
    per_day: dict[date, dict] = defaultdict(
        lambda: {"count": 0, "volume": Decimal(0), "exercises": 0, "groups": set()}
    )
    for session in sessions:
        if session.workout_date < start or session.workout_date > today:
            continue
        bucket = per_day[session.workout_date]
        bucket["count"] += 1
        bucket["exercises"] += len(session.entries)
        bucket["groups"].add(session.muscle_group.name)
        bucket["volume"] += sum(
            (
                Decimal(str(item.weight_kg)) * item.reps
                for entry in session.entries
                for item in entry.sets
            ),
            Decimal(0),
        )

    days = [
        HeatmapDay(
            date=day,
            count=data["count"],
            volume=round2(data["volume"]),
            exercise_count=data["exercises"],
            muscle_groups=sorted(data["groups"]),
        )
        for day, data in sorted(per_day.items())
    ]
    return HeatmapOut(
        start_date=start,
        end_date=today,
        days=days,
        max_count=max((day.count for day in days), default=0),
        total_active_days=len(days),
    )


def build_statistics(
    sessions: list[WorkoutSession], groups: list[MuscleGroup], today: date
) -> DashboardStatistics:
    active_dates = _session_dates(sessions)
    week = week_start(today)
    month = month_start(today)

    sessions_this_week = sum(
        1 for item in sessions if week <= item.workout_date <= today
    )
    workout_days_this_month = len(
        {
            item.workout_date
            for item in sessions
            if month <= item.workout_date <= today
        }
    )
    total_exercises = sum(len(item.entries) for item in sessions)

    group_counts: dict[UUID, int] = defaultdict(int)
    for session in sessions:
        group_counts[session.muscle_group_id] += 1
    most_trained = None
    most_trained_count = 0
    if group_counts:
        group_by_id = {group.id: group for group in groups}
        winner_id = max(
            group_counts,
            key=lambda gid: (
                group_counts[gid],
                -(group_by_id[gid].display_order if gid in group_by_id else 99),
            ),
        )
        if winner_id in group_by_id:
            most_trained = group_brief(group_by_id[winner_id])
            most_trained_count = group_counts[winner_id]

    best_per_exercise: dict[UUID, dict] = {}
    exercise_session_ids: dict[UUID, set] = defaultdict(set)
    for session in sorted(sessions, key=lambda item: item.workout_date):
        for entry in session.entries:
            exercise_session_ids[entry.exercise_id].add(entry.id)
            max_weight = max(
                (Decimal(str(item.weight_kg)) for item in entry.sets),
                default=Decimal(0),
            )
            best_rep = max((item.reps for item in entry.sets), default=0)
            current = best_per_exercise.get(entry.exercise_id)
            if current is None or max_weight > current["weight"]:
                best_per_exercise[entry.exercise_id] = {
                    "weight": max_weight,
                    "reps": best_rep,
                    "date": session.workout_date,
                    "exercise": entry.exercise,
                    "group": session.muscle_group,
                }

    recent_prs: list[PersonalRecord] = []
    for exercise_id, record in best_per_exercise.items():
        if record["weight"] <= 0:
            continue
        if len(exercise_session_ids[exercise_id]) < 2:
            continue
        if record["date"] < today - timedelta(days=30):
            continue
        recent_prs.append(
            PersonalRecord(
                exercise_id=str(exercise_id),
                exercise_name=record["exercise"].name,
                muscle_group=group_brief(record["group"]),
                weight_kg=round2(record["weight"]),
                reps=record["reps"],
                date=record["date"],
                is_all_time_record=True,
            )
        )
    recent_prs.sort(key=lambda item: (item.date, item.weight_kg), reverse=True)

    return DashboardStatistics(
        sessions_this_week=sessions_this_week,
        workout_days_this_month=workout_days_this_month,
        total_exercises=total_exercises,
        total_sessions=len(sessions),
        total_workout_days=len(active_dates),
        most_trained_group=most_trained,
        most_trained_group_sessions=most_trained_count,
        recent_personal_records=recent_prs[:5],
        week_start=week,
        month_start=month,
    )


def build_group_cards(
    sessions: list[WorkoutSession],
    groups: list[MuscleGroup],
    pending_review_ids: set[UUID],
    today: date,
) -> list[MuscleGroupCard]:
    cards = []
    window_start = today - timedelta(days=6)
    for group in groups:
        group_sessions = [item for item in sessions if item.muscle_group_id == group.id]
        last_date = max((item.workout_date for item in group_sessions), default=None)
        exercise_count = sum(len(item.entries) for item in group_sessions)
        recent_sessions = sum(
            1 for item in group_sessions if window_start <= item.workout_date <= today
        )
        cards.append(
            MuscleGroupCard(
                muscle_group=group_brief(group),
                last_workout_date=last_date,
                exercise_count=exercise_count,
                sessions_last_7_days=recent_sessions,
                recent_activity=recent_sessions > 0,
                pending_review=group.id in pending_review_ids,
            )
        )
    return cards


def dashboard_for_user(db: Session, user: User) -> DashboardOut:
    today = today_local()
    groups = list_groups(db)
    sessions = user_sessions(db, user.id)
    active_dates = _session_dates(sessions)
    stats = build_statistics(sessions, groups, today)
    pending = pending_recovery(db, user.id)

    states = list(
        db.scalars(
            select(ProgressionState).where(ProgressionState.user_id == user.id)
        ).all()
    )
    pending_review_ids = {state.muscle_group_id for state in states if state.review_pending}

    recent = [
        RecentSession(
            id=str(item.id),
            muscle_group=group_brief(item.muscle_group),
            workout_date=item.workout_date,
            entry_count=len(item.entries),
            total_volume=round2(
                sum(
                    (
                        Decimal(str(workout_set.weight_kg)) * workout_set.reps
                        for entry in item.entries
                        for workout_set in entry.sets
                    ),
                    Decimal(0),
                )
            ),
            created_at=item.created_at,
        )
        for item in sessions[:6]
    ]

    return DashboardOut(
        user=user_out(user),
        header=HeaderStats(
            display_name=user.display_name,
            today=today,
            current_streak=current_streak(active_dates, today),
            total_workout_days=len(active_dates),
            total_exercises=stats.total_exercises,
        ),
        muscle_groups=build_group_cards(sessions, groups, pending_review_ids, today),
        pending_recovery=pending,
        statistics=stats,
        heatmap=build_heatmap(sessions, today),
        recent_sessions=recent,
    )


def heatmap_for_user(db: Session, user: User) -> HeatmapOut:
    today = today_local()
    sessions = user_sessions(db, user.id, from_date=today - timedelta(days=HEATMAP_DAYS - 1))
    return build_heatmap(sessions, today)


def statistics_for_user(db: Session, user: User) -> DashboardStatistics:
    today = today_local()
    groups = list_groups(db)
    sessions = user_sessions(db, user.id)
    return build_statistics(sessions, groups, today)
