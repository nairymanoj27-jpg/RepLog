from __future__ import annotations

import os
import sys
import uuid
from collections.abc import Generator
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

# Point the app and Alembic at the isolated test database before importing app code.
TEST_DB_URL = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog_test",
)
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ["TEST_DATABASE_URL"] = TEST_DB_URL
os.environ["ENVIRONMENT"] = "test"
os.environ["SECRET_KEY"] = "test-only-secret-key-with-at-least-32-characters"
os.environ["COOKIE_SECURE"] = "false"
os.environ["ALEMBIC_DATABASE_URL"] = TEST_DB_URL

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine, text  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app.database import get_db  # noqa: E402
from app.main import app  # noqa: E402

engine = create_engine(TEST_DB_URL, pool_pre_ping=True)
TestingSessionLocal = sessionmaker(
    bind=engine, autoflush=False, autocommit=False, expire_on_commit=False
)


def _run_migrations() -> None:
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", TEST_DB_URL.replace("%", "%%"))
    os.environ["ALEMBIC_DATABASE_URL"] = TEST_DB_URL
    command.upgrade(config, "head")


@pytest.fixture(scope="session", autouse=True)
def prepare_database() -> Generator[None, None, None]:
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
        connection.execute(text("GRANT ALL ON SCHEMA public TO public"))
    _run_migrations()
    yield
    engine.dispose()


@pytest.fixture(autouse=True)
def clean_database() -> Generator[None, None, None]:
    yield
    with engine.begin() as connection:
        connection.execute(
            text(
                "TRUNCATE TABLE progression_events, recovery_feedback, progression_state, "
                "workout_sets, workout_entries, workout_sessions, exercises, users "
                "RESTART IDENTITY CASCADE"
            )
        )


def _override_get_db() -> Generator:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client() -> Generator[TestClient, None, None]:
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture()
def db_session():
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def user_client(client: TestClient) -> TestClient:
    email = f"user-{uuid.uuid4().hex[:10]}@example.com"
    response = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "password": "password123",
            "display_name": "Test Lifter",
        },
    )
    assert response.status_code == 201, response.text
    return client


@pytest.fixture()
def groups(user_client: TestClient) -> dict[str, dict]:
    response = user_client.get("/api/muscle-groups")
    assert response.status_code == 200
    return {group["slug"]: group for group in response.json()}


@pytest.fixture()
def second_user_client() -> Generator[TestClient, None, None]:
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        email = f"other-{uuid.uuid4().hex[:10]}@example.com"
        response = test_client.post(
            "/api/auth/register",
            json={
                "email": email,
                "password": "password123",
                "display_name": "Other Lifter",
            },
        )
        assert response.status_code == 201, response.text
        yield test_client
    app.dependency_overrides.clear()
