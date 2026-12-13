import uuid
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    Exercise,
    MuscleGroup,
    RecoveryFeedback,
    WorkoutEntry,
    WorkoutSession,
    WorkoutSet,
)
from app.timeutils import today_local
from tests.helpers import DEFAULT_SETS, make_entry


def _db_ids(db: Session, session_id: str) -> tuple[WorkoutSession, WorkoutEntry, Exercise]:
    session = db.get(WorkoutSession, uuid.UUID(session_id))
    assert session is not None
    entry = db.scalar(select(WorkoutEntry).where(WorkoutEntry.session_id == session.id))
    assert entry is not None
    exercise = db.get(Exercise, entry.exercise_id)
    assert exercise is not None
    return session, entry, exercise


def test_database_rejects_entry_without_three_sets(
    user_client: TestClient, groups, db_session
):
    entry = make_entry(user_client, groups["chest"]["id"], today_local())
    session, _, exercise = _db_ids(db_session, entry["session_id"])

    orphan = WorkoutEntry(session_id=session.id, exercise_id=exercise.id)
    db_session.add(orphan)
    with pytest.raises((IntegrityError, DBAPIError)):
        db_session.commit()
    db_session.rollback()

    remaining = db_session.scalar(select(WorkoutEntry.id).where(WorkoutEntry.session_id == session.id))
    assert remaining is not None


def test_database_rejects_removing_a_set(user_client: TestClient, groups, db_session):
    entry = make_entry(user_client, groups["chest"]["id"], today_local())
    _, entry_row, _ = _db_ids(db_session, entry["session_id"])
    workout_set = db_session.scalar(
        select(WorkoutSet).where(WorkoutSet.entry_id == entry_row.id)
    )
    assert workout_set is not None
    db_session.delete(workout_set)
    with pytest.raises((IntegrityError, DBAPIError)):
        db_session.commit()
    db_session.rollback()

    count = len(
        db_session.scalars(select(WorkoutSet).where(WorkoutSet.entry_id == entry_row.id)).all()
    )
    assert count == 3


def test_database_rejects_sixth_entry(user_client: TestClient, groups, db_session):
    chest = groups["chest"]
    for index in range(5):
        make_entry(user_client, chest["id"], today_local(), name=f"Exercise {index}")
    session_row = db_session.scalar(
        select(WorkoutSession).where(
            WorkoutSession.muscle_group_id == uuid.UUID(chest["id"])
        )
    )
    assert session_row is not None
    exercise = db_session.scalar(
        select(Exercise).where(Exercise.muscle_group_id == uuid.UUID(chest["id"]))
    )
    assert exercise is not None
    extra = WorkoutEntry(session_id=session_row.id, exercise_id=exercise.id)
    db_session.add(extra)
    with pytest.raises((IntegrityError, DBAPIError)):
        db_session.commit()
    db_session.rollback()


def test_database_rejects_future_session(user_client: TestClient, groups, db_session):
    chest = groups["chest"]
    future = WorkoutSession(
        user_id=uuid.UUID(user_client.get("/api/auth/me").json()["id"]),
        muscle_group_id=uuid.UUID(chest["id"]),
        workout_date=today_local() + timedelta(days=1),
    )
    db_session.add(future)
    with pytest.raises((IntegrityError, DBAPIError)):
        db_session.commit()
    db_session.rollback()


def test_database_rejects_mismatched_recovery_feedback(
    user_client: TestClient, groups, db_session
):
    today = today_local()
    chest_entry = make_entry(
        user_client, groups["chest"]["id"], today - timedelta(days=1), name="Bench Press"
    )
    back_entry = make_entry(
        user_client, groups["back"]["id"], today - timedelta(days=1), name="Barbell Row"
    )
    user_id = uuid.UUID(user_client.get("/api/auth/me").json()["id"])
    session, _, _ = _db_ids(db_session, chest_entry["session_id"])
    back_group = db_session.scalar(
        select(MuscleGroup).where(MuscleGroup.slug == "back")
    )
    assert back_group is not None

    mismatched = RecoveryFeedback(
        user_id=user_id,
        muscle_group_id=back_group.id,
        session_id=session.id,
        feedback_date=today,
        response="nothing",
    )
    db_session.add(mismatched)
    with pytest.raises((IntegrityError, DBAPIError)):
        db_session.commit()
    db_session.rollback()

    # Sanity: the valid API path for the other session still works.
    response = user_client.post(
        "/api/recovery/feedback",
        json={"session_id": back_entry["session_id"], "response": "nothing"},
    )
    assert response.status_code == 201


def test_second_user_cannot_access_workout_data(
    user_client: TestClient, second_user_client: TestClient, groups
):
    chest = groups["chest"]
    entry = make_entry(user_client, chest["id"], today_local())
    session_id = entry["session_id"]
    entry_id = entry["id"]

    assert second_user_client.get(f"/api/workouts/{session_id}").status_code == 404
    assert (
        second_user_client.put(
            f"/api/workout-entries/{entry_id}", json={"sets": DEFAULT_SETS}
        ).status_code
        == 404
    )
    assert second_user_client.delete(f"/api/workout-entries/{entry_id}").status_code == 404
    assert second_user_client.delete(f"/api/workouts/{session_id}").status_code == 404
    assert second_user_client.get(f"/api/analytics/{entry_id}").status_code == 404
    assert (
        second_user_client.post(
            "/api/recovery/feedback",
            json={"session_id": session_id, "response": "feels_good"},
        ).status_code
        == 404
    )

    other_dashboard = second_user_client.get("/api/dashboard").json()
    assert other_dashboard["statistics"]["total_sessions"] == 0
    assert other_dashboard["heatmap"]["days"] == []
    assert other_dashboard["header"]["total_exercises"] == 0

    owner_dashboard = user_client.get("/api/dashboard").json()
    assert owner_dashboard["statistics"]["total_sessions"] == 1


def test_session_date_update_with_feedback_rejected(user_client: TestClient, groups):
    chest = groups["chest"]
    yesterday = today_local() - timedelta(days=1)
    entry = make_entry(user_client, chest["id"], yesterday)
    feedback = user_client.post(
        "/api/recovery/feedback",
        json={"session_id": entry["session_id"], "response": "moderate"},
    )
    assert feedback.status_code == 201

    update = user_client.put(
        f"/api/workouts/{entry['session_id']}",
        json={"workout_date": str(today_local() - timedelta(days=2))},
    )
    assert update.status_code == 409
    assert update.json()["error"]["code"] == "session_has_feedback"
