"""Prepare an isolated PostgreSQL database for REPLOG end-to-end tests.

Run with the backend virtualenv so psycopg and Alembic are available:

    E2E_DATABASE_URL=postgresql+psycopg://.../replog_e2e \
      .venv/Scripts/python.exe ../e2e/scripts/setup_db.py

The script refuses to reset a database whose name does not end in ``_e2e``.
"""

from __future__ import annotations

import os
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg import sql

DEFAULT_URL = (
    "postgresql+psycopg://replog:replog_dev_password@127.0.0.1:5433/replog_e2e"
)
BACKEND_DIR = Path(__file__).resolve().parents[2] / "backend"


def split_url(database_url: str) -> tuple[str, str, int, str, str]:
    normalized = database_url.replace("postgresql+psycopg://", "postgresql://", 1)
    parts = urlsplit(normalized)
    if parts.scheme != "postgresql":
        raise SystemExit(f"Unsupported E2E database URL: {database_url}")
    database = parts.path.lstrip("/")
    if not database:
        raise SystemExit("E2E database URL must include a database name")
    if not database.endswith("_e2e"):
        raise SystemExit(
            f"Refusing to reset {database!r}: E2E database names must end in '_e2e'."
        )
    return (
        parts.hostname or "127.0.0.1",
        parts.username or "",
        parts.port or 5432,
        database,
        parts.password or "",
    )


def build_dsn(
    host: str, user: str, port: int, database: str, password: str
) -> str:
    credentials = user
    if password:
        credentials = f"{user}:{password}"
    return f"postgresql://{credentials}@{host}:{port}/{database}"


def main() -> None:
    database_url = os.environ.get("E2E_DATABASE_URL", DEFAULT_URL)
    host, user, port, database, password = split_url(database_url)

    admin_dsn = build_dsn(host, user, port, "postgres", password)
    with psycopg.connect(admin_dsn, autocommit=True) as connection:
        exists = connection.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (database,)
        ).fetchone()
        if not exists:
            print(f"Creating database {database!r}...")
            connection.execute(
                sql.SQL("CREATE DATABASE {} ENCODING 'UTF8'").format(
                    sql.Identifier(database)
                )
            )

    database_dsn = build_dsn(host, user, port, database, password)
    print(f"Resetting schema in {database!r}...")
    with psycopg.connect(database_dsn, autocommit=True) as connection:
        connection.execute("DROP SCHEMA IF EXISTS public CASCADE")
        connection.execute("CREATE SCHEMA public")

    print("Applying Alembic migrations...")
    environment = {
        **os.environ,
        "ALEMBIC_DATABASE_URL": database_url,
        "DATABASE_URL": database_url,
    }
    subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=BACKEND_DIR,
        env=environment,
        check=True,
    )
    print(f"E2E database {database!r} is ready.")


if __name__ == "__main__":
    main()
