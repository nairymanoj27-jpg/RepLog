from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi.testclient import TestClient

DEFAULT_SETS = [
    {"set_number": 1, "weight_kg": 60.0, "reps": 10},
    {"set_number": 2, "weight_kg": 60.0, "reps": 10},
    {"set_number": 3, "weight_kg": 60.0, "reps": 10},
]


def make_entry(
    client: TestClient,
    group_id: str,
    workout_date: date | str,
    *,
    name: str = "Bench Press",
    sets: list[dict[str, Any]] | None = None,
    notes: str | None = None,
    expect: int = 201,
) -> dict:
    response = client.post(
        "/api/workout-entries",
        json={
            "muscle_group_id": group_id,
            "workout_date": str(workout_date),
            "exercise_name": name,
            "notes": notes,
            "sets": sets or DEFAULT_SETS,
        },
    )
    assert response.status_code == expect, response.text
    return response.json()


def submit_feedback(
    client: TestClient,
    session_id: str,
    response_value: str = "nothing",
    feedback_date: date | None = None,
    expect: int = 201,
) -> dict:
    payload: dict[str, Any] = {
        "session_id": session_id,
        "response": response_value,
    }
    if feedback_date:
        payload["feedback_date"] = str(feedback_date)
    result = client.post("/api/recovery/feedback", json=payload)
    assert result.status_code == expect, result.text
    return result.json()


def streak_session(
    client: TestClient,
    group_id: str,
    days_ago: int,
    *,
    name: str = "Bench Press",
    weight: float = 60.0,
    reps: int = 10,
    feedback: str = "nothing",
) -> dict:
    from app.timeutils import today_local

    workout_date = today_local() - timedelta(days=days_ago)
    entry = make_entry(
        client,
        group_id,
        workout_date,
        name=name,
        sets=[
            {"set_number": 1, "weight_kg": weight, "reps": reps},
            {"set_number": 2, "weight_kg": weight, "reps": reps},
            {"set_number": 3, "weight_kg": weight, "reps": reps},
        ],
    )
    submit_feedback(client, entry["session_id"], feedback)
    return entry


def analytics(client: TestClient, entry_id: str, range_value: str = "all") -> dict:
    response = client.get(
        f"/api/analytics/{entry_id}", params={"range": range_value}
    )
    assert response.status_code == 200, response.text
    return response.json()
