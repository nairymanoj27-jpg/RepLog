from __future__ import annotations

import re
import uuid
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from app.models import (
    InvitationCode,
    SharingPreference,
    TrainingPartner,
    User,
)
from app.timeutils import today_local
from tests.helpers import make_entry

PASSWORD = "password123"
CODE_PATTERN = re.compile(r"^RPLG(?:-[A-Z2-9]{4}){4}$")


def register(client: TestClient, email: str, display_name: str) -> dict:
    response = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": PASSWORD,
            "display_name": display_name,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["user"]


def login(client: TestClient, email: str) -> dict:
    response = client.post(
        "/api/auth/login", json={"email": email, "password": PASSWORD}
    )
    assert response.status_code == 200, response.text
    return response.json()["user"]


@pytest.fixture()
def people(client: TestClient) -> dict[str, dict]:
    alice = register(client, "alice@example.com", "Alice Lifter")
    bob = register(client, "bob@example.com", "Bob Lifter")
    carol = register(client, "carol@example.com", "Carol Lifter")
    return {"alice": alice, "bob": bob, "carol": carol}


def invite(client: TestClient, email: str, expect: int = 201) -> dict:
    response = client.post("/api/partners/invitations", json={"email": email})
    assert response.status_code == expect, response.text
    return response.json() if expect < 300 else {}


def overview(client: TestClient) -> dict:
    response = client.get("/api/partners")
    assert response.status_code == 200, response.text
    return response.json()


def connect(client: TestClient, inviter_email: str, invitee_email: str) -> dict:
    login(client, inviter_email)
    invitation = invite(client, invitee_email)
    login(client, invitee_email)
    response = client.post(f"/api/partners/invitations/{invitation['id']}/accept")
    assert response.status_code == 200, response.text
    return response.json()


def test_invitation_accept_creates_single_partner_connection(
    client: TestClient, people: dict[str, dict]
):
    alice = people["alice"]
    bob = people["bob"]

    login(client, "alice@example.com")
    invitation = invite(client, "BOB@example.com")
    assert CODE_PATTERN.match(invitation["code"])
    assert invitation["status"] == "pending"
    assert invitation["inviter"]["display_name"] == "Alice Lifter"
    assert invitation["invitee"]["display_name"] == "Bob Lifter"
    assert "email" not in invitation["inviter"]
    assert "email" not in invitation["invitee"]

    alice_overview = overview(client)
    assert alice_overview["partners"] == []
    assert alice_overview["incoming_invitations"] == []
    assert [item["id"] for item in alice_overview["outgoing_invitations"]] == [
        invitation["id"]
    ]

    login(client, "bob@example.com")
    bob_overview = overview(client)
    assert [item["id"] for item in bob_overview["incoming_invitations"]] == [
        invitation["id"]
    ]

    login(client, "carol@example.com")
    forbidden_accept = client.post(
        f"/api/partners/invitations/{invitation['id']}/accept"
    )
    assert forbidden_accept.status_code == 404

    login(client, "bob@example.com")
    accepted = client.post(f"/api/partners/invitations/{invitation['id']}/accept")
    assert accepted.status_code == 200, accepted.text
    body = accepted.json()
    assert body["partner"]["display_name"] == "Alice Lifter"
    assert body["partner"]["id"] == alice["id"]

    bob_overview = overview(client)
    assert len(bob_overview["partners"]) == 1
    partner = bob_overview["partners"][0]
    assert partner["id"] == alice["id"]
    assert partner["comparison_enabled"] is False
    assert bob_overview["incoming_invitations"] == []

    login(client, "alice@example.com")
    duplicate = invite(client, "bob@example.com", expect=409)
    assert duplicate == {}
    assert len(overview(client)["outgoing_invitations"]) == 0

    response = client.delete(f"/api/partners/{bob['id']}")
    assert response.status_code == 204
    assert overview(client)["partners"] == []

    # Once disconnected, a fresh invitation is allowed again.
    re_invite = invite(client, "bob@example.com")
    assert re_invite["status"] == "pending"


def test_duplicate_reverse_and_invalid_invitations_are_rejected(
    client: TestClient, people: dict[str, dict]
):
    login(client, "alice@example.com")
    invite(client, "bob@example.com")

    login(client, "bob@example.com")
    reverse = client.post(
        "/api/partners/invitations", json={"email": "alice@example.com"}
    )
    assert reverse.status_code == 409
    assert reverse.json()["error"]["code"] == "invitation_pending"

    self_invite = client.post(
        "/api/partners/invitations", json={"email": "bob@example.com"}
    )
    assert self_invite.status_code == 400
    assert self_invite.json()["error"]["code"] == "self_invitation"

    unknown = client.post(
        "/api/partners/invitations", json={"email": "nobody@example.com"}
    )
    assert unknown.status_code == 404
    assert unknown.json()["error"]["code"] == "invitee_not_found"


def test_expired_invitation_cannot_be_redeemed_or_accepted(
    client: TestClient, people: dict[str, dict], db_session
):
    login(client, "alice@example.com")
    invitation = invite(client, "bob@example.com")
    invitation_id = uuid.UUID(invitation["id"])

    db_session.execute(
        update(InvitationCode)
        .where(InvitationCode.id == invitation_id)
        .values(expires_at=datetime.now(tz=UTC) - timedelta(minutes=1))
    )
    db_session.commit()

    login(client, "bob@example.com")
    accept = client.post(f"/api/partners/invitations/{invitation_id}/accept")
    assert accept.status_code == 409
    assert accept.json()["error"]["code"] == "invitation_expired"

    redeem = client.post(
        "/api/partners/invitations/redeem", json={"code": invitation["code"]}
    )
    assert redeem.status_code == 409
    assert redeem.json()["error"]["code"] == "invitation_expired"

    # Viewing the overview expires the stale invitation persistently.
    assert overview(client)["incoming_invitations"] == []
    db_session.expire_all()
    stored = db_session.get(InvitationCode, invitation_id)
    assert stored is not None
    assert stored.status == "expired"


def test_reject_and_cancel_flow(client: TestClient, people: dict[str, dict]):
    login(client, "alice@example.com")
    invitation = invite(client, "bob@example.com")

    login(client, "bob@example.com")
    rejected = client.post(f"/api/partners/invitations/{invitation['id']}/reject")
    assert rejected.status_code == 204
    assert overview(client)["incoming_invitations"] == []

    later_accept = client.post(
        f"/api/partners/invitations/{invitation['id']}/accept"
    )
    assert later_accept.status_code == 409

    login(client, "alice@example.com")
    second = invite(client, "bob@example.com")

    login(client, "bob@example.com")
    cannot_cancel = client.delete(f"/api/partners/invitations/{second['id']}")
    assert cannot_cancel.status_code == 404

    login(client, "alice@example.com")
    cancelled = client.delete(f"/api/partners/invitations/{second['id']}")
    assert cancelled.status_code == 204
    assert overview(client)["outgoing_invitations"] == []

    login(client, "bob@example.com")
    after_cancel = client.post(f"/api/partners/invitations/{second['id']}/accept")
    assert after_cancel.status_code == 409
    assert after_cancel.json()["error"]["code"] == "invitation_not_pending"


def test_redeem_requires_the_intended_invitee(
    client: TestClient, people: dict[str, dict]
):
    login(client, "alice@example.com")
    invitation = invite(client, "bob@example.com")

    login(client, "carol@example.com")
    wrong_user = client.post(
        "/api/partners/invitations/redeem", json={"code": invitation["code"]}
    )
    assert wrong_user.status_code == 404

    login(client, "bob@example.com")
    redeemed = client.post(
        "/api/partners/invitations/redeem",
        json={"code": invitation["code"].lower()},
    )
    assert redeemed.status_code == 200, redeemed.text
    assert redeemed.json()["partner"]["display_name"] == "Alice Lifter"


def test_shared_activity_never_exposes_private_workout_data(
    client: TestClient, people: dict[str, dict]
):
    alice = people["alice"]
    bob = people["bob"]
    connect(client, "alice@example.com", "bob@example.com")

    login(client, "alice@example.com")
    groups = {
        group["slug"]: group for group in client.get("/api/muscle-groups").json()
    }
    today = today_local()
    make_entry(
        client,
        groups["chest"]["id"],
        today,
        name="Bench Press",
        notes="Private Alice note",
        sets=[
            {"set_number": 1, "weight_kg": 82.5, "reps": 8},
            {"set_number": 2, "weight_kg": 82.5, "reps": 8},
            {"set_number": 3, "weight_kg": 82.5, "reps": 7},
        ],
    )

    login(client, "bob@example.com")
    make_entry(
        client,
        groups["chest"]["id"],
        today,
        name="Bench Press",
        notes="Private Bob note",
        sets=[
            {"set_number": 1, "weight_kg": 60, "reps": 10},
            {"set_number": 2, "weight_kg": 60, "reps": 10},
            {"set_number": 3, "weight_kg": 60, "reps": 9},
        ],
    )
    make_entry(client, groups["legs"]["id"], today, name="Back Squat")

    response = client.get(f"/api/partners/{alice['id']}")
    assert response.status_code == 200, response.text
    detail = response.json()

    assert detail["partner"]["id"] == alice["id"]
    assert detail["partner"]["display_name"] == "Alice Lifter"
    assert "email" not in detail["partner"]
    assert detail["sharing"]["enabled"] is False
    assert len(detail["calendar"]) == 1
    day = detail["calendar"][0]
    assert day["date"] == str(today)
    assert {group["slug"] for group in day["you"]} == {"chest", "legs"}
    assert {group["slug"] for group in day["partner"]} == {"chest"}
    assert {group["slug"] for group in day["shared"]} == {"chest"}
    assert len(detail["co_training_days"]) == 1
    assert {group["slug"] for group in detail["shared_muscle_groups"]} == {"chest"}

    activity = detail["recent_activity"]
    assert len(activity) == 3
    for item in activity:
        assert set(item) == {
            "date",
            "user_id",
            "display_name",
            "is_you",
            "muscle_group",
            "exercise_count",
        }
        assert item["exercise_count"] == 1

    serialized = response.text.lower()
    for private_value in (
        "82.5",
        '"sets"',
        '"reps"',
        '"notes"',
        "private alice note",
        "private bob note",
        "recovery",
        "weight_kg",
    ):
        assert private_value not in serialized


def test_comparison_requires_mutual_opt_in_and_matches_exact_exercises(
    client: TestClient, people: dict[str, dict]
):
    alice = people["alice"]
    bob = people["bob"]
    connect(client, "alice@example.com", "bob@example.com")

    login(client, "alice@example.com")
    groups = {
        group["slug"]: group for group in client.get("/api/muscle-groups").json()
    }
    today = today_local()
    make_entry(
        client,
        groups["chest"]["id"],
        today - timedelta(days=4),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 50, "reps": 10},
            {"set_number": 2, "weight_kg": 50, "reps": 10},
            {"set_number": 3, "weight_kg": 50, "reps": 10},
        ],
    )
    make_entry(
        client,
        groups["chest"]["id"],
        today,
        name="  bench   PRESS ",
        sets=[
            {"set_number": 1, "weight_kg": 55, "reps": 8},
            {"set_number": 2, "weight_kg": 55, "reps": 8},
            {"set_number": 3, "weight_kg": 55, "reps": 7},
        ],
    )
    make_entry(client, groups["legs"]["id"], today, name="Back Squat")

    login(client, "bob@example.com")
    make_entry(
        client,
        groups["chest"]["id"],
        today - timedelta(days=2),
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 40, "reps": 12},
            {"set_number": 2, "weight_kg": 40, "reps": 12},
            {"set_number": 3, "weight_kg": 40, "reps": 12},
        ],
    )
    make_entry(
        client,
        groups["chest"]["id"],
        today,
        name="Bench Press",
        sets=[
            {"set_number": 1, "weight_kg": 45, "reps": 10},
            {"set_number": 2, "weight_kg": 45, "reps": 10},
            {"set_number": 3, "weight_kg": 45, "reps": 10},
        ],
    )
    make_entry(client, groups["back"]["id"], today, name="Deadlift")

    hidden = client.get(f"/api/partners/{alice['id']}/comparison")
    assert hidden.status_code == 200, hidden.text
    assert hidden.json()["enabled"] is False
    assert hidden.json()["common_exercises"] == []
    assert hidden.json()["you_totals"] is None
    assert hidden.json()["partner_totals"] is None

    one_sided = client.put(
        f"/api/partners/{alice['id']}/comparison", json={"enabled": True}
    )
    assert one_sided.status_code == 200
    assert one_sided.json() == {
        "you_share": True,
        "partner_shares": False,
        "enabled": False,
    }
    still_hidden = client.get(f"/api/partners/{alice['id']}/comparison").json()
    assert still_hidden["enabled"] is False
    assert still_hidden["common_exercises"] == []

    login(client, "alice@example.com")
    both = client.put(
        f"/api/partners/{bob['id']}/comparison", json={"enabled": True}
    )
    assert both.status_code == 200
    assert both.json()["enabled"] is True

    comparison = client.get(f"/api/partners/{bob['id']}/comparison")
    assert comparison.status_code == 200, comparison.text
    data = comparison.json()
    assert data["enabled"] is True
    assert data["sharing"] == {
        "you_share": True,
        "partner_shares": True,
        "enabled": True,
    }

    # Only the same exercise is compared. Alice's squat and Bob's deadlift
    # must never be presented as equivalent.
    assert len(data["common_exercises"]) == 1
    exercise = data["common_exercises"][0]
    assert exercise["exercise_name"].strip().lower().replace("  ", " ") == "bench press"
    assert exercise["muscle_group"]["slug"] == "chest"
    assert exercise["you"]["first_top_weight"] == 50.0
    assert exercise["you"]["latest_top_weight"] == 55.0
    assert exercise["you"]["weight_change"] == 5.0
    assert exercise["partner"]["first_top_weight"] == 40.0
    assert exercise["partner"]["latest_top_weight"] == 45.0
    assert exercise["partner"]["weight_change"] == 5.0
    assert [point["top_weight"] for point in exercise["partner"]["series"]] == [
        40.0,
        45.0,
    ]

    assert data["you_totals"]["sessions"] == 3
    assert data["partner_totals"]["sessions"] == 3
    assert data["you_totals"]["total_volume"] > 0
    assert data["partner_totals"]["total_volume"] > 0
    assert len(data["weekly"]) >= 1
    assert sum(week["you_sessions"] for week in data["weekly"]) == 3
    assert sum(week["partner_sessions"] for week in data["weekly"]) == 3

    revoked = client.put(
        f"/api/partners/{bob['id']}/comparison", json={"enabled": False}
    )
    assert revoked.status_code == 200
    assert revoked.json()["enabled"] is False
    revoked_view = client.get(f"/api/partners/{bob['id']}/comparison").json()
    assert revoked_view["enabled"] is False
    assert revoked_view["common_exercises"] == []
    assert revoked_view["you_totals"] is None


def test_partner_endpoints_prevent_cross_user_access(
    client: TestClient, people: dict[str, dict]
):
    alice = people["alice"]
    bob = people["bob"]
    connect(client, "alice@example.com", "bob@example.com")

    login(client, "carol@example.com")
    assert overview(client)["partners"] == []

    detail = client.get(f"/api/partners/{bob['id']}")
    assert detail.status_code == 404

    comparison = client.get(f"/api/partners/{bob['id']}/comparison")
    assert comparison.status_code == 404

    toggle = client.put(
        f"/api/partners/{bob['id']}/comparison", json={"enabled": True}
    )
    assert toggle.status_code == 404

    disconnect = client.delete(f"/api/partners/{bob['id']}")
    assert disconnect.status_code == 404

    self_detail = client.get(f"/api/partners/{people['carol']['id']}")
    assert self_detail.status_code == 404

    client.post("/api/auth/logout")
    anonymous = client.get("/api/partners")
    assert anonymous.status_code == 401

    # Alice and Bob remain connected after Carol's attempts.
    login(client, "alice@example.com")
    assert len(overview(client)["partners"]) == 1


def test_database_constraints_block_duplicate_partners_and_pending_pairs(
    client: TestClient, people: dict[str, dict], db_session
):
    alice_id = uuid.UUID(people["alice"]["id"])
    bob_id = uuid.UUID(people["bob"]["id"])
    first, second = sorted((alice_id, bob_id))
    db_session.add(TrainingPartner(user_a_id=first, user_b_id=second))
    db_session.commit()

    duplicate = TrainingPartner(
        user_a_id=second,
        user_b_id=first,
    )
    db_session.add(duplicate)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    reversed_first, reversed_second = sorted((bob_id, alice_id))
    reversed_pair = TrainingPartner(
        user_a_id=reversed_first, user_b_id=reversed_second
    )
    db_session.add(reversed_pair)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()

    db_session.execute(
        select(TrainingPartner).execution_options(populate_existing=True)
    )
    rows = db_session.scalars(select(TrainingPartner)).all()
    assert len(rows) == 1

    # One sharing preference per user per partnership.
    partner = rows[0]
    db_session.add(
        SharingPreference(
            training_partner_id=partner.id,
            user_id=alice_id,
            comparison_enabled=False,
        )
    )
    db_session.commit()
    db_session.add(
        SharingPreference(
            training_partner_id=partner.id,
            user_id=alice_id,
            comparison_enabled=True,
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_partial_index_prevents_two_pending_invitations_for_a_pair(
    client: TestClient, people: dict[str, dict], db_session
):
    alice_id = uuid.UUID(people["alice"]["id"])
    bob_id = uuid.UUID(people["bob"]["id"])
    alice = db_session.get(User, alice_id)
    bob = db_session.get(User, bob_id)
    assert alice is not None and bob is not None

    db_session.add(
        InvitationCode(
            inviter_id=alice.id,
            invitee_id=bob.id,
            code="RPLG-AAAA-AAAA-AAAA-AAAA",
            status="pending",
            expires_at=datetime.now(tz=UTC) + timedelta(days=7),
        )
    )
    db_session.commit()

    db_session.add(
        InvitationCode(
            inviter_id=bob.id,
            invitee_id=alice.id,
            code="RPLG-BBBB-BBBB-BBBB-BBBB",
            status="pending",
            expires_at=datetime.now(tz=UTC) + timedelta(days=7),
        )
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()
