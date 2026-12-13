from __future__ import annotations

from datetime import date
from uuid import UUID

from sqlalchemy import delete, exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.config import settings
from app.errors import ApiError, not_found
from app.models import (
    Exercise,
    MuscleGroup,
    WorkoutEntry,
    WorkoutSession,
    WorkoutSet,
)
from app.schemas.workouts import EntryOut, SessionOut, WorkoutEntryCreate, WorkoutEntryUpdate
from app.serializers import entry_out, entry_volume, session_out, session_summary
from app.services.exercises import get_or_create_exercise
from app.services.progression import recompute_after_deletion
from app.timeutils import today_local
from app.utils import quantize_weight

SESSION_OPTIONS = (
    joinedload(WorkoutSession.muscle_group),
    joinedload(WorkoutSession.recovery_feedback),
    selectinload(WorkoutSession.entries).joinedload(WorkoutEntry.exercise),
    selectinload(WorkoutSession.entries).selectinload(WorkoutEntry.sets),
)

ENTRY_OPTIONS = (
    joinedload(WorkoutEntry.session).joinedload(WorkoutSession.muscle_group),
    joinedload(WorkoutEntry.session).joinedload(WorkoutSession.recovery_feedback),
    joinedload(WorkoutEntry.exercise),
    selectinload(WorkoutEntry.sets),
)


def _nonempty_session_clause():
    return exists().where(WorkoutEntry.session_id == WorkoutSession.id)


def _session_stmt():
    return (
        select(WorkoutSession)
        .options(*SESSION_OPTIONS)
        .where(_nonempty_session_clause())
    )


def load_session(db: Session, user_id: UUID, session_id: UUID) -> WorkoutSession:
    session = db.scalar(
        select(WorkoutSession)
        .options(*SESSION_OPTIONS)
        .where(
            WorkoutSession.id == session_id,
            WorkoutSession.user_id == user_id,
        )
    )
    if not session:
        raise not_found("Workout session not found")
    return session


def load_entry(db: Session, user_id: UUID, entry_id: UUID) -> WorkoutEntry:
    entry = db.scalar(
        select(WorkoutEntry)
        .join(WorkoutSession, WorkoutSession.id == WorkoutEntry.session_id)
        .options(*ENTRY_OPTIONS)
        .where(
            WorkoutEntry.id == entry_id,
            WorkoutSession.user_id == user_id,
        )
        .execution_options(populate_existing=True)
    )
    if not entry:
        raise not_found("Exercise entry not found")
    return entry


def _get_or_create_session(
    db: Session,
    user_id: UUID,
    group: MuscleGroup,
    workout_date: date,
    lock: bool = True,
) -> WorkoutSession:
    stmt = select(WorkoutSession).where(
        WorkoutSession.user_id == user_id,
        WorkoutSession.muscle_group_id == group.id,
        WorkoutSession.workout_date == workout_date,
    )
    if lock:
        stmt = stmt.with_for_update()
    session = db.scalar(stmt)
    if session:
        return session

    session = WorkoutSession(
        user_id=user_id,
        muscle_group_id=group.id,
        workout_date=workout_date,
    )
    db.add(session)
    db.flush()
    return session


def _handle_integrity_error(db: Session, exc: IntegrityError, fallback: str) -> ApiError:
    db.rollback()
    message = fallback
    try:
        pg_message = exc.orig.diag.message_primary  # type: ignore[attr-defined]
        if pg_message:
            message = pg_message
    except Exception:
        pass
    return ApiError(409, "integrity_error", message)


def _add_sets(
    db: Session, entry: WorkoutEntry, payload_sets: list
) -> None:
    for item in payload_sets:
        db.add(
            WorkoutSet(
                entry_id=entry.id,
                set_number=item.set_number,
                weight_kg=quantize_weight(item.weight_kg),
                reps=item.reps,
            )
        )
    db.flush()


def create_entry(db: Session, user_id: UUID, payload: WorkoutEntryCreate) -> EntryOut:
    group = db.get(MuscleGroup, payload.muscle_group_id)
    if not group:
        raise not_found("Muscle group not found")

    try:
        session = _get_or_create_session(
            db, user_id, group, payload.workout_date, lock=True
        )
        count = db.scalar(
            select(func.count(WorkoutEntry.id)).where(
                WorkoutEntry.session_id == session.id
            )
        )
        if count is not None and count >= settings.max_entries_per_session:
            raise ApiError(
                409,
                "entry_limit_reached",
                (
                    f"You can record up to {settings.max_entries_per_session} exercises "
                    "per muscle group per day."
                ),
                {"limit": settings.max_entries_per_session, "count": count},
            )

        exercise = get_or_create_exercise(
            db,
            user_id,
            group.id,
            payload.exercise_name,
            default_target_reps=settings.default_target_reps,
        )
        duplicate = db.scalar(
            select(WorkoutEntry.id).where(
                WorkoutEntry.session_id == session.id,
                WorkoutEntry.exercise_id == exercise.id,
            )
        )
        if duplicate:
            raise ApiError(
                409,
                "duplicate_exercise",
                "This exercise is already recorded for this day. Edit that entry instead.",
            )

        entry = WorkoutEntry(
            session_id=session.id,
            exercise_id=exercise.id,
            notes=payload.notes,
        )
        db.add(entry)
        db.flush()
        _add_sets(db, entry, payload.sets)
        db.commit()

        entry = load_entry(db, user_id, entry.id)
        return entry_out(entry)
    except ApiError:
        db.rollback()
        raise
    except IntegrityError as exc:
        raise _handle_integrity_error(
            db, exc, "Could not save this exercise. Please check the details."
        ) from exc


def update_entry(
    db: Session, user_id: UUID, entry_id: UUID, payload: WorkoutEntryUpdate
) -> EntryOut:
    entry = load_entry(db, user_id, entry_id)
    session = entry.session
    try:
        if payload.exercise_name:
            exercise = get_or_create_exercise(
                db,
                user_id,
                session.muscle_group_id,
                payload.exercise_name,
                default_target_reps=settings.default_target_reps,
            )
            if exercise.id != entry.exercise_id:
                duplicate = db.scalar(
                    select(WorkoutEntry.id).where(
                        WorkoutEntry.session_id == session.id,
                        WorkoutEntry.exercise_id == exercise.id,
                        WorkoutEntry.id != entry.id,
                    )
                )
                if duplicate:
                    raise ApiError(
                        409,
                        "duplicate_exercise",
                        "This exercise is already recorded for this day.",
                    )
                entry.exercise_id = exercise.id

        entry.notes = payload.notes
        db.execute(delete(WorkoutSet).where(WorkoutSet.entry_id == entry.id))
        db.flush()
        _add_sets(db, entry, payload.sets)
        db.commit()

        entry = load_entry(db, user_id, entry.id)
        return entry_out(entry)
    except ApiError:
        db.rollback()
        raise
    except IntegrityError as exc:
        raise _handle_integrity_error(
            db, exc, "Could not update this exercise."
        ) from exc


def delete_entry(db: Session, user_id: UUID, entry_id: UUID) -> None:
    entry = load_entry(db, user_id, entry_id)
    session = entry.session
    group_id = session.muscle_group_id
    session_id = session.id
    entry_id_saved = entry.id

    try:
        db.delete(entry)
        db.flush()
        remaining = db.scalar(
            select(func.count(WorkoutEntry.id)).where(
                WorkoutEntry.session_id == session_id,
                WorkoutEntry.id != entry_id_saved,
            )
        )
        if not remaining:
            session_row = db.get(WorkoutSession, session_id)
            if session_row:
                db.delete(session_row)
                db.flush()
        recompute_after_deletion(db, user_id, group_id)
        db.commit()
    except IntegrityError as exc:
        raise _handle_integrity_error(db, exc, "Could not delete this exercise.") from exc


def create_session(db: Session, user_id: UUID, group_id: UUID, workout_date: date) -> SessionOut:
    group = db.get(MuscleGroup, group_id)
    if not group:
        raise not_found("Muscle group not found")
    if workout_date > today_local():
        raise ApiError(400, "future_date", "Workout date cannot be in the future")

    try:
        session = _get_or_create_session(db, user_id, group, workout_date)
        session_id = session.id
        db.commit()
        session = load_session(db, user_id, session_id)
        return session_out(session)
    except IntegrityError as exc:
        db.rollback()
        # Concurrent creation: fetch the existing session instead of failing.
        session = db.scalar(
            select(WorkoutSession)
            .options(*SESSION_OPTIONS)
            .where(
                WorkoutSession.user_id == user_id,
                WorkoutSession.muscle_group_id == group_id,
                WorkoutSession.workout_date == workout_date,
            )
        )
        if session:
            return session_out(session)
        raise _handle_integrity_error(
            db, exc, "Could not create the workout session."
        ) from exc


def update_session(
    db: Session, user_id: UUID, session_id: UUID, workout_date: date
) -> SessionOut:
    session = load_session(db, user_id, session_id)
    if session.recovery_feedback:
        raise ApiError(
            409,
            "session_has_feedback",
            "A session with recovery feedback cannot be moved to another date.",
        )
    if workout_date > today_local():
        raise ApiError(400, "future_date", "Workout date cannot be in the future")

    conflict = db.scalar(
        select(WorkoutSession.id).where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.muscle_group_id == session.muscle_group_id,
            WorkoutSession.workout_date == workout_date,
            WorkoutSession.id != session.id,
        )
    )
    if conflict:
        raise ApiError(
            409,
            "session_date_conflict",
            "A workout already exists for this muscle group on that date.",
        )
    try:
        session.workout_date = workout_date
        db.commit()
        return session_out(load_session(db, user_id, session_id))
    except IntegrityError as exc:
        raise _handle_integrity_error(
            db, exc, "Could not move this workout session."
        ) from exc


def delete_session(db: Session, user_id: UUID, session_id: UUID) -> None:
    session = load_session(db, user_id, session_id)
    group_id = session.muscle_group_id
    try:
        db.delete(session)
        db.flush()
        recompute_after_deletion(db, user_id, group_id)
        db.commit()
    except IntegrityError as exc:
        raise _handle_integrity_error(db, exc, "Could not delete this session.") from exc


def list_sessions(
    db: Session,
    user_id: UUID,
    *,
    group_id: UUID | None = None,
    workout_date: date | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int = 30,
    offset: int = 0,
) -> tuple[list[SessionOut], int]:
    conditions = [WorkoutSession.user_id == user_id, _nonempty_session_clause()]
    if group_id:
        conditions.append(WorkoutSession.muscle_group_id == group_id)
    if workout_date:
        conditions.append(WorkoutSession.workout_date == workout_date)
    if from_date:
        conditions.append(WorkoutSession.workout_date >= from_date)
    if to_date:
        conditions.append(WorkoutSession.workout_date <= to_date)

    total = db.scalar(
        select(func.count(WorkoutSession.id)).where(*conditions)
    ) or 0
    sessions = list(
        db.scalars(
            _session_stmt()
            .where(*conditions)
            .order_by(
                WorkoutSession.workout_date.desc(),
                WorkoutSession.created_at.desc(),
            )
            .limit(limit)
            .offset(offset)
        ).all()
    )
    return [session_out(item) for item in sessions], total


def session_for_date(
    db: Session, user_id: UUID, group_id: UUID, workout_date: date
) -> SessionOut | None:
    session = db.scalar(
        _session_stmt().where(
            WorkoutSession.user_id == user_id,
            WorkoutSession.muscle_group_id == group_id,
            WorkoutSession.workout_date == workout_date,
        )
    )
    return session_out(session) if session else None


def user_sessions(
    db: Session,
    user_id: UUID,
    *,
    from_date: date | None = None,
    to_date: date | None = None,
    limit: int | None = None,
) -> list[WorkoutSession]:
    stmt = (
        select(WorkoutSession)
        .options(*SESSION_OPTIONS)
        .where(WorkoutSession.user_id == user_id, _nonempty_session_clause())
        .order_by(WorkoutSession.workout_date.desc(), WorkoutSession.created_at.desc())
    )
    if from_date:
        stmt = stmt.where(WorkoutSession.workout_date >= from_date)
    if to_date:
        stmt = stmt.where(WorkoutSession.workout_date <= to_date)
    if limit:
        stmt = stmt.limit(limit)
    return list(db.scalars(stmt).all())


def exercise_history(
    db: Session, user_id: UUID, exercise_id: UUID, from_date: date | None = None
) -> list[WorkoutEntry]:
    stmt = (
        select(WorkoutEntry)
        .join(WorkoutSession, WorkoutSession.id == WorkoutEntry.session_id)
        .options(
            joinedload(WorkoutEntry.sets),
            joinedload(WorkoutEntry.session),
            joinedload(WorkoutEntry.exercise),
            joinedload(WorkoutEntry.session).joinedload(WorkoutSession.muscle_group),
        )
        .where(
            WorkoutSession.user_id == user_id,
            WorkoutEntry.exercise_id == exercise_id,
        )
        .order_by(WorkoutSession.workout_date.asc())
    )
    if from_date:
        stmt = stmt.where(WorkoutSession.workout_date >= from_date)
    return list(db.scalars(stmt).unique().all())


def trip_entry_volume(entry: WorkoutEntry) -> float:
    return entry_volume(entry)
