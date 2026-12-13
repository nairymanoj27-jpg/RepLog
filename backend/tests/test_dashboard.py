from datetime import timedelta

from fastapi.testclient import TestClient

from app.timeutils import month_start, today_local, week_start
from tests.helpers import make_entry


def test_heatmap_uses_only_saved_workouts(client: TestClient, groups):
    chest = groups["chest"]
    back = groups["back"]
    today = today_local()
    yesterday = today - timedelta(days=1)

    # Empty session must not light up the heatmap.
    client.post(
        "/api/workouts",
        json={"muscle_group_id": chest["id"], "workout_date": str(today - timedelta(days=2))},
    )

    make_entry(client, chest["id"], today)
    make_entry(client, back["id"], yesterday, name="Barbell Row")
    make_entry(client, chest["id"], yesterday, name="Chest Fly")

    heatmap = client.get("/api/dashboard/heatmap").json()
    assert heatmap["end_date"] == str(today)
    assert heatmap["total_active_days"] == 2
    by_date = {day["date"]: day for day in heatmap["days"]}
    assert by_date[str(today)]["count"] == 1
    assert by_date[str(today)]["exercise_count"] == 1
    assert by_date[str(today)]["muscle_groups"] == ["Chest"]
    assert by_date[str(yesterday)]["count"] == 2
    assert by_date[str(yesterday)]["exercise_count"] == 2
    assert set(by_date[str(yesterday)]["muscle_groups"]) == {"Back", "Chest"}
    assert by_date[str(yesterday)]["volume"] > 0

    dashboard = client.get("/api/dashboard").json()
    assert dashboard["heatmap"]["total_active_days"] == 2
    assert dashboard["header"]["total_workout_days"] == 2


def test_dashboard_statistics_from_records(client: TestClient, groups):
    chest = groups["chest"]
    back = groups["back"]
    today = today_local()

    make_entry(client, chest["id"], today, name="Bench Press")
    make_entry(client, chest["id"], today, name="Chest Fly")
    make_entry(client, back["id"], today, name="Barbell Row")
    make_entry(client, back["id"], today - timedelta(days=1), name="Lat Pulldown")

    stats = client.get("/api/dashboard/statistics").json()
    assert stats["total_sessions"] == 3
    assert stats["total_exercises"] == 4
    assert stats["total_workout_days"] == 2
    yesterday = today - timedelta(days=1)
    expected_week_sessions = 3 if yesterday >= week_start(today) else 2
    assert stats["sessions_this_week"] == expected_week_sessions
    expected_month_days = 2 if yesterday >= month_start(today) else 1
    assert stats["workout_days_this_month"] == expected_month_days
    assert stats["most_trained_group"]["slug"] == "back"
    assert stats["most_trained_group_sessions"] == 2
    assert stats["week_start"] == str(week_start(today))

    dashboard = client.get("/api/dashboard").json()
    header = dashboard["header"]
    assert header["current_streak"] == 2
    assert header["total_exercises"] == 4
    assert header["total_workout_days"] == 2

    cards = {card["muscle_group"]["slug"]: card for card in dashboard["muscle_groups"]}
    assert len(cards) == 6
    assert cards["chest"]["last_workout_date"] == str(today)
    assert cards["chest"]["exercise_count"] == 2
    assert cards["chest"]["sessions_last_7_days"] == 1
    assert cards["legs"]["last_workout_date"] is None
    assert cards["legs"]["recent_activity"] is False


def test_recent_personal_records(client: TestClient, groups):
    chest = groups["chest"]
    today = today_local()
    make_entry(
        client,
        chest["id"],
        today - timedelta(days=1),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 60, "reps": 10},
            {"set_number": 2, "weight_kg": 60, "reps": 9},
            {"set_number": 3, "weight_kg": 60, "reps": 8},
        ],
    )
    make_entry(
        client,
        chest["id"],
        today,
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 65, "reps": 10},
            {"set_number": 2, "weight_kg": 65, "reps": 9},
            {"set_number": 3, "weight_kg": 62.5, "reps": 8},
        ],
    )
    stats = client.get("/api/dashboard/statistics").json()
    prs = stats["recent_personal_records"]
    assert len(prs) == 1
    assert prs[0]["exercise_name"] == "Bench Press"
    assert prs[0]["weight_kg"] == 65.0
    assert prs[0]["date"] == str(today)


def test_dashboard_pending_recovery_and_recent_sessions(client: TestClient, groups):
    yesterday = today_local() - timedelta(days=1)
    make_entry(client, groups["chest"]["id"], yesterday)
    make_entry(client, groups["back"]["id"], yesterday, name="Barbell Row")

    dashboard = client.get("/api/dashboard").json()
    assert len(dashboard["pending_recovery"]) == 2
    groups_pending = {
        item["muscle_group"]["slug"] for item in dashboard["pending_recovery"]
    }
    assert groups_pending == {"chest", "back"}
    assert all(item["days_since_workout"] == 1 for item in dashboard["pending_recovery"])
    assert len(dashboard["recent_sessions"]) == 2
    assert dashboard["statistics"]["sessions_this_week"] >= 2
