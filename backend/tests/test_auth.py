import uuid

from fastapi.testclient import TestClient


def test_register_login_logout_and_me(client: TestClient):
    email = f"auth-{uuid.uuid4().hex[:8]}@example.com"
    response = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123", "display_name": "Ada"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["user"]["email"] == email
    assert body["user"]["display_name"] == "Ada"
    assert "replog_session" in response.cookies

    me = client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["email"] == email

    assert client.post("/api/auth/logout").status_code == 200
    assert client.get("/api/auth/me").status_code == 401

    login = client.post(
        "/api/auth/login", json={"email": email, "password": "password123"}
    )
    assert login.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_email_is_case_insensitive(client: TestClient):
    email = f"MixedCase-{uuid.uuid4().hex[:6]}@Example.com"
    register = client.post(
        "/api/auth/register",
        json={"email": email, "password": "password123"},
    )
    assert register.status_code == 201
    assert register.json()["user"]["email"] == email.lower()
    client.post("/api/auth/logout")

    login = client.post(
        "/api/auth/login",
        json={"email": email.upper(), "password": "password123"},
    )
    assert login.status_code == 200


def test_duplicate_registration_rejected(client: TestClient):
    email = f"dupe-{uuid.uuid4().hex[:8]}@example.com"
    first = client.post(
        "/api/auth/register", json={"email": email, "password": "password123"}
    )
    assert first.status_code == 201
    second = client.post(
        "/api/auth/register", json={"email": email, "password": "password123"}
    )
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "email_taken"


def test_invalid_credentials(client: TestClient):
    email = f"bad-{uuid.uuid4().hex[:8]}@example.com"
    client.post(
        "/api/auth/register", json={"email": email, "password": "password123"}
    )
    client.post("/api/auth/logout")
    response = client.post(
        "/api/auth/login", json={"email": email, "password": "wrong-password"}
    )
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "invalid_credentials"


def test_validation_errors_are_structured(client: TestClient):
    response = client.post(
        "/api/auth/register", json={"email": "not-an-email", "password": "short"}
    )
    assert response.status_code == 422
    payload = response.json()
    assert payload["error"]["code"] == "validation_error"
    assert isinstance(payload["error"]["details"]["fields"], list)
    assert len(payload["error"]["details"]["fields"]) >= 2


def test_private_endpoints_require_authentication(client: TestClient):
    for path in (
        "/api/dashboard",
        "/api/dashboard/heatmap",
        "/api/muscle-groups",
        "/api/workouts",
        "/api/recovery/pending",
        "/api/recovery/history",
    ):
        response = client.get(path)
        assert response.status_code == 401, path
