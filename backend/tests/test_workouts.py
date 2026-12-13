from datetime import date, timedelta

from fastapi.testclient import TestClient

from app.timeutils import today_local
from tests.helpers import DEFAULT_SETS, make_entry


def test_create_entry_persists_three_sets(client: TestClient, groups, db_session):
    chest = groups["chest"]
    entry = make_entry(
        client,
        chest["id"],
        today_local(),
        sets=[
            {"set_number": 1, "weight_kg": 20, "reps": 12},
            {"set_number": 2, "weight_kg": 20.5, "reps": 10},
            {"set_number": 3, "weight_kg": 20, "reps": 8},
        ],
        notes="Slow eccentric",
    )
    assert entry["exercise"]["name"] == "Bench Press"
    assert len(entry["sets"]) == 3
    assert [s["set_number"] for s in entry["sets"]] == [1, 2, 3]
    assert entry["sets"][1]["weight_kg"] == 20.5
    assert entry["total_volume"] == 20 * 12 + 20.5 * 10 + 20 * 8
    assert entry["notes"] == "Slow eccentric"

    listed = client.get(
        "/api/workouts",
        params={"muscle_group_id": chest["id"], "date": str(today_local())},
    )
    assert listed.status_code == 200
    data = listed.json()
    assert data["total"] == 1
    assert len(data["items"][0]["entries"]) == 1

    detail = client.get(f"/api/workouts/{entry['session_id']}")
    assert detail.status_code == 200
    assert detail.json()["entries"][0]["id"] == entry["id"]

    from app.models import WorkoutSet
    from sqlalchemy import select

    sets = db_session.scalars(select(WorkoutSet)).all()
    assert len(sets) == 3


def test_appends_to_existing_session_for_same_day(client: TestClient, groups):
    chest = groups["chest"]
    first = make_entry(client, chest["id"], today_local(), name="Bench Press")
    second = make_entry(client, chest["id"], today_local(), name="Chest Fly")
    assert first["session_id"] == second["session_id"]

    session = client.get(f"/api/workouts/{first['session_id']}").json()
    assert len(session["entries"]) == 2
    assert {entry["exercise"]["name"] for entry in session["entries"]} == {
        "Bench Press",
        "Chest Fly",
    }


def test_max_five_exercises_per_group_per_day(client: TestClient, groups):
    chest = groups["chest"]
    for index in range(5):
        make_entry(client, chest["id"], today_local(), name=f"Chest Exercise {index}")

    response = client.post(
        "/api/workout-entries",
        json={
            "muscle_group_id": chest["id"],
            "workout_date": str(today_local()),
            "exercise_name": "Sixth Exercise",
            "sets": DEFAULT_SETS,
        },
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "entry_limit_reached"

    # A different muscle group still has its own independent limit.
    make_entry(client, groups["back"]["id"], today_local(), name="Barbell Row")


def test_exactly_three_sets_required(client: TestClient, groups):
    chest = groups["chest"]
    base = {
        "muscle_group_id": chest["id"],
        "workout_date": str(today_local()),
        "exercise_name": "Bench Press",
    }
    two_sets = client.post(
        "/api/workout-entries",
        json={
            **base,
            "sets": [
                {"set_number": 1, "weight_kg": 50, "reps": 10},
                {"set_number": 2, "weight_kg": 50, "reps": 10},
            ],
        },
    )
    assert two_sets.status_code == 422

    four_sets = client.post(
        "/api/workout-entries",
        json={
            **base,
            "sets": [
                *DEFAULT_SETS,
                {"set_number": 1, "weight_kg": 50, "reps": 10},
            ],
        },
    )
    assert four_sets.status_code == 422

    duplicate_numbers = client.post(
        "/api/workout-entries",
        json={
            **base,
            "sets": [
                {"set_number": 1, "weight_kg": 50, "reps": 10},
                {"set_number": 1, "weight_kg": 50, "reps": 10},
                {"set_number": 2, "weight_kg": 50, "reps": 10},
            ],
        },
    )
    assert duplicate_numbers.status_code == 422


def test_weight_and_rep_validation(client: TestClient, groups):
    chest = groups["chest"]
    cases = [
        [{"set_number": 1, "weight_kg": -1, "reps": 10}, *DEFAULT_SETS[1:]],
        [{"set_number": 1, "weight_kg": 20, "reps": 0}, *DEFAULT_SETS[1:]],
        [{"set_number": 1, "weight_kg": 20, "reps": -5}, *DEFAULT_SETS[1:]],
        [{"set_number": 1, "weight_kg": 20.001, "reps": 10.5}, *DEFAULT_SETS[1:]],
    ]
    for sets in cases:
        response = client.post(
            "/api/workout-entries",
            json={
                "muscle_group_id": chest["id"],
                "workout_date": str(today_local()),
                "exercise_name": "Bad Entry",
                "sets": sets,
            },
        )
        assert response.status_code == 422, sets


def test_future_workout_date_rejected(client: TestClient, groups):
    response = client.post(
        "/api/workout-entries",
        json={
            "muscle_group_id": groups["chest"]["id"],
            "workout_date": str(today_local() + timedelta(days=1)),
            "exercise_name": "Bench Press",
            "sets": DEFAULT_SETS,
        },
    )
    assert response.status_code == 422


def test_duplicate_exercise_names_are_normalized(client: TestClient, groups):
    chest = groups["chest"]
    make_entry(client, chest["id"], today_local(), name="Bench Press")
    response = client.post(
        "/api/workout-entries",
        json={
            "muscle_group_id": chest["id"],
            "workout_date": str(today_local()),
            "exercise_name": "  bench   press ",
            "sets": DEFAULT_SETS,
        },
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "duplicate_exercise"


def test_edit_entry_replaces_sets_and_preserves_volume(client: TestClient, groups):
    chest = groups["chest"]
    entry = make_entry(client, chest["id"], today_local())
    response = client.put(
        f"/api/workout-entries/{entry['id']}",
        json={
            "exercise_name": "Incline Bench Press",
            "notes": "Updated",
            "sets": [
                {"set_number": 1, "weight_kg": 40, "reps": 12},
                {"set_number": 2, "weight_kg": 42.5, "reps": 10},
                {"set_number": 3, "weight_kg": 45, "reps": 8},
            ],
        },
    )
    assert response.status_code == 200, response.text
    updated = response.json()
    assert updated["exercise"]["name"] == "Incline Bench Press"
    assert updated["notes"] == "Updated"
    assert updated["total_volume"] == 40 * 12 + 42.5 * 10 + 45 * 8
    assert [item["weight_kg"] for item in updated["sets"]] == [40.0, 42.5, 45.0]

    session = client.get(f"/api/workouts/{entry['session_id']}").json()
    assert len(session["entries"]) == 1
    assert len(session["entries"][0]["sets"]) == 3


def test_edit_entry_rejects_duplicate_exercise(client: TestClient, groups):
    chest = groups["chest"]
    first = make_entry(client, chest["id"], today_local(), name="Bench Press")
    make_entry(client, chest["id"], today_local(), name="Chest Fly")
    response = client.put(
        f"/api/workout-entries/{first['id']}",
        json={"exercise_name": "chest fly", "sets": DEFAULT_SETS},
    )
    assert response.status_code == 409


def test_delete_entry_cascades_sets_and_empty_session(client: TestClient, groups):
    chest = groups["chest"]
    entry = make_entry(client, chest["id"], today_local())
    deleted = client.delete(f"/api/workout-entries/{entry['id']}")
    assert deleted.status_code == 204
    assert client.get(f"/api/workouts/{entry['session_id']}").status_code == 404
    assert client.get("/api/workouts").json()["total"] == 0

    from app.models import WorkoutSession, WorkoutSet
    from sqlalchemy import func, select

    from tests.conftest import TestingSessionLocal

    with TestingSessionLocal() as session:
        assert session.scalar(select(func.count(WorkoutSet.id))) == 0
        assert session.scalar(select(func.count(WorkoutSession.id))) == 0


def test_create_session_endpoint_and_empty_session_not_counted(client: TestClient, groups):
    chest = groups["chest"]
    response = client.post(
        "/api/workouts",
        json={"muscle_group_id": chest["id"], "workout_date": str(today_local())},
    )
    assert response.status_code == 200, response.text
    session_id = response.json()["id"]
    assert response.json()["entries"] == []

    assert client.get("/api/workouts").json()["total"] == 0
    assert client.get("/api/dashboard").json()["heatmap"]["days"] == []

    entry = make_entry(client, chest["id"], today_local())
    assert entry["session_id"] == session_id

    repeated = client.post(
        "/api/workouts",
        json={"muscle_group_id": chest["id"], "workout_date": str(today_local())},
    )
    assert repeated.status_code == 200
    assert repeated.json()["id"] == session_id


def test_delete_session_removes_feedback(client: TestClient, groups):
    chest = groups["chest"]
    yesterday = today_local() - timedelta(days=1)
    entry = make_entry(client, chest["id"], yesterday)
    feedback = client.post(
        "/api/recovery/feedback",
        json={"session_id": entry["session_id"], "response": "feels_good"},
    )
    assert feedback.status_code == 201

    assert client.delete(f"/api/workouts/{entry['session_id']}").status_code == 204
    assert client.get("/api/recovery/history").json()["total"] == 0
    assert client.get("/api/recovery/pending").json()["total"] == 0


def test_session_date_update_and_conflict(client: TestClient, groups):
    chest = groups["chest"]
    entry = make_entry(client, chest["id"], today_local() - timedelta(days=2))
    response = client.put(
        f"/api/workouts/{entry['session_id']}",
        json={"workout_date": str(today_local() - timedelta(days=3))},
    )
    assert response.status_code == 200
    assert response.json()["workout_date"] == str(today_local() - timedelta(days=3))

    make_entry(
        client,
        chest["id"],
        today_local() - timedelta(days=1),
        name="Chest Fly",
    )
    conflict = client.put(
        f"/api/workouts/{entry['session_id']}",
        json={"workout_date": str(today_local() - timedelta(days=1))},
    )
    assert conflict.status_code == 409


def test_historical_dates_are_stored_as_calendar_dates(client: TestClient, groups):
    chest = groups["chest"]
    target = date(2025, 7, 4)
    entry = make_entry(client, chest["id"], target)
    assert entry["workout_date"] == "2025-07-04"
    session = client.get(f"/api/workouts/{entry['session_id']}").json()
    assert session["workout_date"] == "2025-07-04"
