from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models import MuscleGroup

SEED_GROUPS: tuple[tuple[str, str, str, int], ...] = (
    ("00000000-0000-4000-8000-000000000001", "shoulders", "Shoulders", 1),
    ("00000000-0000-4000-8000-000000000002", "back", "Back", 2),
    ("00000000-0000-4000-8000-000000000003", "arms", "Arms", 3),
    ("00000000-0000-4000-8000-000000000004", "chest", "Chest", 4),
    ("00000000-0000-4000-8000-000000000005", "core", "Core", 5),
    ("00000000-0000-4000-8000-000000000006", "legs", "Legs", 6),
)


def seed_muscle_groups(db: Session | None = None) -> None:
    """Idempotently ensure the six predefined muscle groups exist."""
    owns_session = db is None
    session = db or SessionLocal()
    try:
        existing = {
            group.slug for group in session.scalars(select(MuscleGroup)).all()
        }
        for raw_id, slug, name, order in SEED_GROUPS:
            if slug not in existing:
                session.add(
                    MuscleGroup(
                        id=raw_id,
                        slug=slug,
                        name=name,
                        display_order=order,
                    )
                )
        session.commit()
    finally:
        if owns_session:
            session.close()
