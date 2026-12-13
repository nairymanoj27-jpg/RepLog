from decimal import Decimal
from typing import Any

from app.models import (
    Exercise,
    MuscleGroup,
    ProgressionEvent,
    RecoveryFeedback,
    WorkoutEntry,
    WorkoutSession,
    WorkoutSet,
    User,
)
from app.schemas.auth import UserOut
from app.schemas.common import MuscleGroupBrief
from app.schemas.recovery import FeedbackOut
from app.schemas.workouts import (
    EntryOut,
    ExerciseBrief,
    RecoveryBrief,
    SessionOut,
    SessionSummary,
    SetOut,
)


def round2(value: float | Decimal) -> float:
    return float(Decimal(str(value)).quantize(Decimal("0.01")))


def group_brief(group: MuscleGroup) -> MuscleGroupBrief:
    return MuscleGroupBrief(id=str(group.id), slug=group.slug, name=group.name)


def user_out(user: User) -> UserOut:
    return UserOut(
        id=str(user.id),
        email=user.email,
        display_name=user.display_name,
        created_at=user.created_at,
    )


def exercise_brief(exercise: Exercise) -> ExerciseBrief:
    return ExerciseBrief(
        id=str(exercise.id),
        name=exercise.name,
        target_reps=exercise.target_reps,
    )


def set_out(workout_set: WorkoutSet) -> SetOut:
    weight = round2(workout_set.weight_kg)
    return SetOut(
        id=str(workout_set.id),
        set_number=workout_set.set_number,
        weight_kg=weight,
        reps=workout_set.reps,
        volume=round2(weight * workout_set.reps),
    )


def entry_volume(entry: WorkoutEntry) -> float:
    return round2(
        sum(Decimal(str(item.weight_kg)) * item.reps for item in entry.sets)
    )


def entry_out(entry: WorkoutEntry) -> EntryOut:
    session = entry.session
    group = session.muscle_group
    return EntryOut(
        id=str(entry.id),
        session_id=str(session.id),
        workout_date=session.workout_date,
        muscle_group=group_brief(group),
        exercise=exercise_brief(entry.exercise),
        notes=entry.notes,
        sets=[set_out(item) for item in sorted(entry.sets, key=lambda s: s.set_number)],
        total_volume=entry_volume(entry),
        created_at=entry.created_at,
    )


def session_out(session: WorkoutSession) -> SessionOut:
    feedback = session.recovery_feedback
    return SessionOut(
        id=str(session.id),
        muscle_group=group_brief(session.muscle_group),
        workout_date=session.workout_date,
        entries=[entry_out(entry) for entry in session.entries],
        total_volume=round2(sum(entry_volume(entry) for entry in session.entries)),
        recovery_feedback=(
            RecoveryBrief(
                id=str(feedback.id),
                response=feedback.response,
                feedback_date=feedback.feedback_date,
            )
            if feedback
            else None
        ),
        created_at=session.created_at,
    )


def session_summary(session: WorkoutSession) -> SessionSummary:
    return SessionSummary(
        id=str(session.id),
        muscle_group=group_brief(session.muscle_group),
        workout_date=session.workout_date,
        entry_count=len(session.entries),
        total_volume=round2(sum(entry_volume(entry) for entry in session.entries)),
        created_at=session.created_at,
    )


def feedback_out(feedback: RecoveryFeedback, safety_warning: str | None = None) -> FeedbackOut:
    return FeedbackOut(
        id=str(feedback.id),
        session_id=str(feedback.session_id),
        muscle_group=group_brief(feedback.muscle_group),
        workout_date=feedback.session.workout_date,
        feedback_date=feedback.feedback_date,
        response=feedback.response,
        created_at=feedback.created_at,
        safety_warning=safety_warning,
    )


def progression_event_out(event: ProgressionEvent) -> dict[str, Any]:
    return {
        "id": str(event.id),
        "event_type": event.event_type,
        "created_at": event.created_at,
        "payload": event.payload,
    }
