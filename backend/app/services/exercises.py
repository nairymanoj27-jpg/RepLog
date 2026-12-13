from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Exercise
from app.utils import normalize_exercise_name


def get_or_create_exercise(
    db: Session,
    user_id: UUID,
    muscle_group_id: UUID,
    name: str,
    default_target_reps: int = 10,
) -> Exercise:
    normalized = normalize_exercise_name(name)
    exercise = db.scalar(
        select(Exercise).where(
            Exercise.user_id == user_id,
            Exercise.muscle_group_id == muscle_group_id,
            Exercise.normalized_name == normalized,
        )
    )
    if exercise:
        return exercise

    exercise = Exercise(
        user_id=user_id,
        muscle_group_id=muscle_group_id,
        name=name,
        normalized_name=normalized,
        target_reps=default_target_reps,
    )
    db.add(exercise)
    db.flush()
    return exercise
