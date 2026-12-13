from datetime import timedelta

from fastapi.testclient import TestClient

from app.timeutils import today_local
from tests.helpers import make_entry, streak_session, submit_feedback


def test_recovery_prompt_scheduling(client: TestClient, groups):
    chest = groups["chest"]
    back = groups["back"]
    today = today_local()

    today_entry = make_entry(client, chest["id"], today, name="Bench Press")
    yesterday_chest = make_entry(
        client, chest["id"], today - timedelta(days=1), name="Bench Press"
    )
    yesterday_back = make_entry(
        client, back["id"], today - timedelta(days=1), name="Barbell Row"
    )
    missed = make_entry(
        client, back["id"], today - timedelta(days=5), name="Lat Pulldown"
    )

    pending = client.get("/api/recovery/pending").json()
    assert pending["total"] == 3
    session_ids = {item["session_id"] for item in pending["items"]}
    assert today_entry["session_id"] not in session_ids
    assert yesterday_chest["session_id"] in session_ids
    assert yesterday_back["session_id"] in session_ids
    assert missed["session_id"] in session_ids
    assert all(item["question"] == "How did your previous workout feel?" for item in pending["items"])
    missed_item = next(item for item in pending["items"] if item["session_id"] == missed["session_id"])
    assert missed_item["days_since_workout"] == 5

    # Two muscle groups trained the same day produce two independent prompts.
    yesterday_groups = {
        item["muscle_group"]["slug"]
        for item in pending["items"]
        if item["workout_date"] == str(today - timedelta(days=1))
    }
    assert yesterday_groups == {"chest", "back"}


def test_feedback_cannot_be_submitted_early_or_twice(client: TestClient, groups):
    chest = groups["chest"]
    today = today_local()
    today_entry = make_entry(client, chest["id"], today)
    early = client.post(
        "/api/recovery/feedback",
        json={"session_id": today_entry["session_id"], "response": "feels_good"},
    )
    assert early.status_code == 400
    assert early.json()["error"]["code"] == "feedback_too_early"

    yesterday_entry = make_entry(
        client, chest["id"], today - timedelta(days=1), name="Bench Press"
    )
    first = client.post(
        "/api/recovery/feedback",
        json={"session_id": yesterday_entry["session_id"], "response": "feels_good"},
    )
    assert first.status_code == 201
    assert first.json()["safety_warning"] is None

    duplicate = client.post(
        "/api/recovery/feedback",
        json={"session_id": yesterday_entry["session_id"], "response": "nothing"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["error"]["code"] == "feedback_exists"

    future = client.post(
        "/api/recovery/feedback",
        json={
            "session_id": yesterday_entry["session_id"],
            "response": "nothing",
            "feedback_date": str(today + timedelta(days=1)),
        },
    )
    assert future.status_code == 422


def test_painful_feedback_returns_safety_warning(client: TestClient, groups):
    entry = make_entry(
        client, groups["chest"]["id"], today_local() - timedelta(days=1)
    )
    response = client.post(
        "/api/recovery/feedback",
        json={"session_id": entry["session_id"], "response": "painful"},
    )
    assert response.status_code == 201
    warning = response.json()["safety_warning"]
    assert warning and "Do not increase weight" in warning
    assert "joint pain" in warning.lower()


def test_independent_group_streaks_and_three_nothing_trigger(client: TestClient, groups):
    chest = groups["chest"]
    back = groups["back"]
    chest_entries = [
        streak_session(client, chest["id"], day, name="Bench Press")
        for day in (1, 2)
    ]
    back_entries = [
        streak_session(client, back["id"], day, name="Barbell Row")
        for day in (1, 2)
    ]
    assert len(chest_entries) == 2 and len(back_entries) == 2

    chest_progress = client.get(f"/api/progression/{chest['id']}").json()
    back_progress = client.get(f"/api/progression/{back['id']}").json()
    assert chest_progress["consecutive_nothing_count"] == 2
    assert chest_progress["review_pending"] is False
    assert back_progress["consecutive_nothing_count"] == 2
    assert back_progress["review_pending"] is False

    streak_session(client, chest["id"], 3, name="Bench Press")
    chest_progress = client.get(f"/api/progression/{chest['id']}").json()
    back_progress = client.get(f"/api/progression/{back['id']}").json()
    assert chest_progress["consecutive_nothing_count"] == 3
    assert chest_progress["review_pending"] is True
    assert back_progress["review_pending"] is False


def test_non_nothing_feedback_resets_streak(client: TestClient, groups):
    chest = groups["chest"]
    order = [
        (1, "nothing"),
        (2, "nothing"),
        (3, "moderate"),
        (4, "nothing"),
        (5, "nothing"),
    ]
    for days_ago, response in order:
        session = make_entry(
            client,
            chest["id"],
            today_local() - timedelta(days=days_ago),
            name="Bench Press",
        )
        submit_feedback(client, session["session_id"], response)

    progress = client.get(f"/api/progression/{chest['id']}").json()
    assert progress["consecutive_nothing_count"] == 2
    assert progress["review_pending"] is False


def test_streak_counts_sessions_not_calendar_days(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (1, 4, 9):
        streak_session(client, chest["id"], days_ago, name="Bench Press")
    progress = client.get(f"/api/progression/{chest['id']}").json()
    assert progress["consecutive_nothing_count"] == 3
    assert progress["review_pending"] is True


def test_progression_recommendation_and_acknowledgement(client: TestClient, groups):
    chest = groups["chest"]
    yesterday_entry = None
    for days_ago in (3, 2, 1):
        entry = streak_session(
            client, chest["id"], days_ago, name="Bench Press", weight=60, reps=10
        )
        if days_ago == 1:
            yesterday_entry = entry

    progress = client.get(f"/api/progression/{chest['id']}").json()
    assert progress["review_pending"] is True
    assert progress["suppressed"] is False
    assert len(progress["recommendations"]) == 1
    recommendation = progress["recommendations"][0]
    assert recommendation["exercise_name"] == "Bench Press"
    assert recommendation["status"] == "increase"
    assert recommendation["current_weight"] == 60.0
    assert recommendation["suggested_weight"] == 62.5
    assert recommendation["target_reps"] == 10
    assert len(recommendation["last_sets"]) == 3

    acknowledged = client.post(f"/api/progression/{chest['id']}/acknowledge")
    assert acknowledged.status_code == 200, acknowledged.text
    body = acknowledged.json()
    assert body["review_pending"] is False
    assert body["consecutive_nothing_count"] == 0
    assert body["recommendations"] == []
    assert body["history"][0]["event_type"] == "acknowledged"
    assert any(event["event_type"] == "triggered" for event in body["history"])

    # Acknowledgement never changes stored weights.
    session = client.get(f"/api/workouts/{yesterday_entry['session_id']}").json()
    assert session["entries"][0]["sets"][0]["weight_kg"] == 60.0

    # A fresh review requires a new three-session streak.
    for days_ago in (6, 5, 4):
        streak_session(client, chest["id"], days_ago, name="Bench Press")
    again = client.get(f"/api/progression/{chest['id']}").json()
    assert again["review_pending"] is True
    assert again["consecutive_nothing_count"] == 3


def test_dismiss_preserves_history_and_resets_review(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (3, 2, 1):
        streak_session(client, chest["id"], days_ago, name="Bench Press")
    response = client.post(
        f"/api/progression/{chest['id']}/dismiss", json={"reason": "Travelling"}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["review_pending"] is False
    dismissed = body["history"][0]
    assert dismissed["event_type"] == "dismissed"
    assert dismissed["payload"]["reason"] == "Travelling"

    no_pending = client.post(f"/api/progression/{chest['id']}/dismiss", json={})
    assert no_pending.status_code == 409


def test_poor_performance_does_not_recommend_increase(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (3, 2):
        streak_session(
            client, chest["id"], days_ago, name="Bench Press", weight=60, reps=10
        )
    # Latest session misses the repetition target.
    entry = make_entry(
        client,
        chest["id"],
        today_local() - timedelta(days=1),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 60, "reps": 10},
            {"set_number": 2, "weight_kg": 60, "reps": 6},
            {"set_number": 3, "weight_kg": 60, "reps": 5},
        ],
    )
    submit_feedback(client, entry["session_id"], "nothing")

    progress = client.get(f"/api/progression/{chest['id']}").json()
    rec = progress["recommendations"][0]
    assert progress["review_pending"] is True
    assert rec["status"] == "maintain"
    assert rec["suggested_weight"] is None
    assert "reps" in rec["reason"]


def test_single_heavy_set_does_not_trigger_increase(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (3, 2):
        streak_session(
            client, chest["id"], days_ago, name="Bench Press", weight=60, reps=10
        )
    entry = make_entry(
        client,
        chest["id"],
        today_local() - timedelta(days=1),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 80, "reps": 3},
            {"set_number": 2, "weight_kg": 60, "reps": 10},
            {"set_number": 3, "weight_kg": 60, "reps": 10},
        ],
    )
    submit_feedback(client, entry["session_id"], "nothing")
    rec = client.get(f"/api/progression/{chest['id']}").json()["recommendations"][0]
    assert rec["status"] == "maintain"
    assert rec["suggested_weight"] is None


def test_insufficient_history_is_not_an_increase(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (3, 2, 1):
        streak_session(client, chest["id"], days_ago, name="Bench Press")
    # A new exercise only performed once.
    extra = make_entry(
        client,
        chest["id"],
        today_local() - timedelta(days=1),
        name="Cable Crossover",
    )
    progress = client.get(f"/api/progression/{chest['id']}").json()
    by_name = {item["exercise_name"]: item for item in progress["recommendations"]}
    assert by_name["Cable Crossover"]["status"] == "insufficient_data"
    assert by_name["Cable Crossover"]["suggested_weight"] is None
    assert by_name["Bench Press"]["status"] == "increase"


def test_painful_feedback_suppresses_pending_recommendations(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (4, 3, 2):
        streak_session(client, chest["id"], days_ago, name="Bench Press")
    assert client.get(f"/api/progression/{chest['id']}").json()["review_pending"] is True

    painful_entry = make_entry(
        client,
        chest["id"],
        today_local() - timedelta(days=1),
        name="Bench Press",
    )
    submit_feedback(client, painful_entry["session_id"], "painful")

    progress = client.get(f"/api/progression/{chest['id']}").json()
    assert progress["review_pending"] is True
    assert progress["suppressed"] is True
    assert progress["suppression_reason"]
    assert all(
        item["status"] == "paused" and item["suggested_weight"] is None
        for item in progress["recommendations"]
    )


def test_no_recommendations_without_pending_review(client: TestClient, groups):
    chest = groups["chest"]
    entry = make_entry(client, chest["id"], today_local(), name="Bench Press")
    progress = client.get(f"/api/progression/{chest['id']}").json()
    assert progress["review_pending"] is False
    assert progress["recommendations"] == []
    assert progress["consecutive_nothing_count"] == 0


def test_recovery_history(client: TestClient, groups):
    chest = groups["chest"]
    for days_ago in (2, 1):
        entry = make_entry(
            client, chest["id"], today_local() - timedelta(days=days_ago), name="Bench Press"
        )
        submit_feedback(client, entry["session_id"], "feels_good")
    history = client.get("/api/recovery/history").json()
    assert history["total"] == 2
    assert all(item["response"] == "feels_good" for item in history["items"])
    assert history["items"][0]["workout_date"] >= history["items"][1]["workout_date"]
