from datetime import timedelta

from fastapi.testclient import TestClient

from app.timeutils import today_local
from tests.helpers import analytics, make_entry


def _sets(weight: float, reps: int = 10):
    return [
        {"set_number": 1, "weight_kg": weight, "reps": reps},
        {"set_number": 2, "weight_kg": weight, "reps": reps},
        {"set_number": 3, "weight_kg": weight, "reps": reps},
    ]


def test_analytics_are_per_exercise_and_use_real_history(client: TestClient, groups):
    chest = groups["chest"]
    today = today_local()
    make_entry(
        client, chest["id"], today - timedelta(days=10), name="Bench Press", sets=_sets(50)
    )
    make_entry(
        client, chest["id"], today - timedelta(days=3), name="Bench Press", sets=_sets(55)
    )
    latest = make_entry(
        client,
        chest["id"],
        today,
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 60, "reps": 10},
            {"set_number": 2, "weight_kg": 60, "reps": 10},
            {"set_number": 3, "weight_kg": 60, "reps": 8},
        ],
    )
    # Same day, same muscle group, different exercise.
    make_entry(
        client,
        chest["id"],
        today,
        name="Chest Fly",
        sets=_sets(20, reps=15),
    )

    data = analytics(client, latest["id"])
    assert data["exercise_name"] == "Bench Press"
    assert data["summary"]["sessions_count"] == 3
    assert data["summary"]["highest_weight"] == 60.0
    assert data["summary"]["highest_reps"] == 10
    assert data["summary"]["total_sets"] == 9
    assert data["summary"]["personal_record_weight"] == 60.0
    assert data["summary"]["personal_record_date"] == str(today)
    assert data["summary"]["volume_change_pct"] == 1.82
    assert data["summary"]["best_set"]["weight_kg"] == 60.0
    assert len(data["weight_reps"]) == 9
    assert len(data["weekly"]) == 3
    assert all(point["weight_kg"] <= 60 for point in data["weight_reps"])
    assert not any(point["weight_kg"] == 20 for point in data["weight_reps"])

    fly = make_entry(
        client,
        chest["id"],
        today - timedelta(days=1),
        name="Chest Fly",
        sets=_sets(22.5, reps=12),
    )
    fly_data = analytics(client, fly["id"])
    assert fly_data["exercise_name"] == "Chest Fly"
    assert fly_data["summary"]["sessions_count"] == 2
    assert fly_data["summary"]["highest_weight"] == 22.5
    assert fly_data["summary"]["total_sets"] == 6


def test_analytics_range_filters(client: TestClient, groups):
    chest = groups["chest"]
    today = today_local()
    make_entry(
        client, chest["id"], today - timedelta(days=10), name="Bench Press", sets=_sets(50)
    )
    make_entry(
        client, chest["id"], today - timedelta(days=3), name="Bench Press", sets=_sets(55)
    )
    latest = make_entry(
        client, chest["id"], today, name="Bench Press", sets=_sets(60)
    )

    seven = analytics(client, latest["id"], "7d")
    assert seven["summary"]["sessions_count"] == 2
    assert len(seven["weight_reps"]) == 6
    thirty = analytics(client, latest["id"], "30d")
    assert thirty["summary"]["sessions_count"] == 3
    all_time = analytics(client, latest["id"], "all")
    assert all_time["summary"]["sessions_count"] == 3

    sub = client.get(
        f"/api/analytics/{latest['id']}/weekly-progression", params={"range": "7d"}
    )
    assert sub.status_code == 200
    assert len(sub.json()) == 2
    weight_reps = client.get(
        f"/api/analytics/{latest['id']}/weight-reps", params={"range": "7d"}
    )
    assert len(weight_reps.json()) == 6


def test_weekly_progression_uses_session_tops(client: TestClient, groups):
    chest = groups["chest"]
    today = today_local()
    entry = make_entry(
        client,
        chest["id"],
        today - timedelta(days=1),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 70, "reps": 5},
            {"set_number": 2, "weight_kg": 60, "reps": 10},
            {"set_number": 3, "weight_kg": 50, "reps": 12},
        ],
    )
    data = analytics(client, entry["id"])
    assert data["weekly"][0]["max_weight"] == 70.0
    assert data["weekly"][0]["top_set_weight"] == 70.0
    assert data["weekly"][0]["top_set_reps"] == 5
    assert data["weekly"][0]["total_volume"] == 70 * 5 + 60 * 10 + 50 * 12
    assert "week_label" in data["weekly"][0]


def test_single_session_has_no_volume_change(client: TestClient, groups):
    entry = make_entry(client, groups["arms"]["id"], today_local(), name="Bicep Curl")
    data = analytics(client, entry["id"])
    assert data["summary"]["sessions_count"] == 1
    assert data["summary"]["volume_change_pct"] is None
