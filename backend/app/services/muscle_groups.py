from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import not_found
from app.models import MuscleGroup

MUSCLE_GROUPS: tuple[tuple[str, str, int], ...] = (
    ("shoulders", "Shoulders", 1),
    ("back", "Back", 2),
    ("arms", "Arms", 3),
    ("chest", "Chest", 4),
    ("core", "Core", 5),
    ("legs", "Legs", 6),
)


def list_groups(db: Session) -> list[MuscleGroup]:
    return list(
        db.scalars(select(MuscleGroup).order_by(MuscleGroup.display_order)).all()
    )


def get_group(db: Session, group_id: UUID) -> MuscleGroup:
    group = db.get(MuscleGroup, group_id)
    if not group:
        raise not_found("Muscle group not found")
    return group


def get_group_by_slug(db: Session, slug: str) -> MuscleGroup:
    group = db.scalar(select(MuscleGroup).where(MuscleGroup.slug == slug))
    if not group:
        raise not_found("Muscle group not found")
    return group
