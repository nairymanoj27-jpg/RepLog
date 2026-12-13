from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal
from uuid import UUID

from sqlalchemy.orm import Session

from app.errors import not_found
from app.models import Exercise, WorkoutEntry, WorkoutSession
from app.schemas.analytics import (
    AnalyticsOut,
    AnalyticsSummary,
    BestSet,
    WeeklyProgressionPoint,
    WeightRepsPoint,
)
from app.serializers import group_brief, round2
from app.services.workouts import exercise_history, load_entry
from app.timeutils import iso_week_label, today_local, week_start

RANGE_DAYS = {"7d": 7, "30d": 30, "3m": 90, "all": None}


def _range_start(range_value: str) -> date | None:
    days = RANGE_DAYS.get(range_value)
    if days is None:
        return None
    return today_local() - timedelta(days=days - 1)


def _entry_volume(entry: WorkoutEntry) -> Decimal:
    return sum(
        (Decimal(str(item.weight_kg)) * item.reps for item in entry.sets),
        Decimal(0),
    )


def exercise_analytics(
    db: Session,
    user_id: UUID,
    entry_id: UUID,
    range_value: str = "all",
) -> AnalyticsOut:
    entry = load_entry(db, user_id, entry_id)
    exercise: Exercise = entry.exercise
    group = entry.session.muscle_group

    all_entries = exercise_history(db, user_id, exercise.id)
    start = _range_start(range_value)
    entries = [
        item
        for item in all_entries
        if start is None or item.session.workout_date >= start
    ]

    weight_reps: list[WeightRepsPoint] = []
    weekly: list[WeeklyProgressionPoint] = []
    total_volume = Decimal(0)
    total_sets = 0
    highest_weight = Decimal(0)
    highest_reps = 0

    for item in entries:
        sets = sorted(item.sets, key=lambda s: s.set_number)
        if not sets:
            continue
        item_volume = _entry_volume(item)
        total_volume += item_volume
        total_sets += len(sets)
        max_set = max(sets, key=lambda s: (Decimal(str(s.weight_kg)), s.reps))
        max_weight = max(Decimal(str(s.weight_kg)) for s in sets)
        for workout_set in sets:
            weight_reps.append(
                WeightRepsPoint(
                    date=item.session.workout_date,
                    entry_id=str(item.id),
                    set_number=workout_set.set_number,
                    weight_kg=round2(workout_set.weight_kg),
                    reps=workout_set.reps,
                )
            )
            highest_weight = max(highest_weight, Decimal(str(workout_set.weight_kg)))
            highest_reps = max(highest_reps, workout_set.reps)

        week = week_start(item.session.workout_date)
        weekly.append(
            WeeklyProgressionPoint(
                date=item.session.workout_date,
                week_start=week,
                week_label=iso_week_label(week),
                max_weight=round2(max_weight),
                total_volume=round2(item_volume),
                top_set_weight=round2(max_set.weight_kg),
                top_set_reps=max_set.reps,
            )
        )

    weight_reps.sort(key=lambda p: (p.date, p.set_number))
    weekly.sort(key=lambda p: p.date)

    best_set: BestSet | None = None
    if total_sets:
        best_candidate = max(
            (
                (set_item, item)
                for item in entries
                for set_item in item.sets
            ),
            key=lambda pair: (Decimal(str(pair[0].weight_kg)), pair[0].reps),
        )
        best_set = BestSet(
            weight_kg=round2(best_candidate[0].weight_kg),
            reps=best_candidate[0].reps,
            date=best_candidate[1].session.workout_date,
            set_number=best_candidate[0].set_number,
        )

    personal_record_weight = Decimal(0)
    personal_record_date: date | None = None
    for item in all_entries:
        for workout_set in item.sets:
            weight = Decimal(str(workout_set.weight_kg))
            if weight > personal_record_weight or (
                weight == personal_record_weight and personal_record_date is None
            ):
                personal_record_weight = weight
                personal_record_date = item.session.workout_date

    volume_change_pct: float | None = None
    if len(entries) >= 2:
        current_volume = _entry_volume(entries[-1])
        previous_volume = _entry_volume(entries[-2])
        if previous_volume > 0:
            volume_change_pct = round2(
                (current_volume - previous_volume) / previous_volume * 100
            )

    latest_performed = (
        all_entries[-1].session.workout_date if all_entries else None
    )

    summary = AnalyticsSummary(
        total_volume=round2(total_volume),
        highest_weight=round2(highest_weight),
        highest_reps=highest_reps,
        best_set=best_set,
        sessions_count=len(entries),
        personal_record_weight=round2(personal_record_weight),
        personal_record_date=personal_record_date,
        latest_performed_date=latest_performed,
        volume_change_pct=volume_change_pct,
        total_sets=total_sets,
    )

    return AnalyticsOut(
        entry_id=str(entry.id),
        exercise_id=str(exercise.id),
        exercise_name=exercise.name,
        muscle_group=group_brief(group),
        range=range_value,
        summary=summary,
        weight_reps=weight_reps,
        weekly=weekly,
    )
