"""Configuration helpers that deployment depends on."""

import pytest

from app.config import Settings, normalize_database_url


def test_normalize_database_url_accepts_plain_postgres_prefixes() -> None:
    expected = "postgresql+psycopg://u:p@host/db"
    assert normalize_database_url("postgres://u:p@host/db") == expected
    assert normalize_database_url("postgresql://u:p@host/db") == expected


def test_normalize_database_url_is_idempotent() -> None:
    url = "postgresql+psycopg://u:p@host/db"
    assert normalize_database_url(url) == url


def test_normalize_database_url_leaves_other_drivers_alone() -> None:
    assert normalize_database_url("sqlite:///./local.db") == "sqlite:///./local.db"


def test_cors_origin_list_strips_whitespace_and_trailing_slashes() -> None:
    settings = Settings(cors_origins=" https://a.example/ , https://b.example ,, ")
    assert settings.cors_origin_list == ["https://a.example", "https://b.example"]


def test_production_rejects_wildcard_cors(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import main

    production = Settings(
        environment="production",
        secret_key="x" * 40,
        cookie_secure=True,
        cors_origins="*",
    )
    monkeypatch.setattr(main, "settings", production)

    with pytest.raises(RuntimeError, match="CORS_ORIGINS"):
        main._validate_production_config()


def test_production_accepts_explicit_origins(monkeypatch: pytest.MonkeyPatch) -> None:
    from app import main

    production = Settings(
        environment="production",
        secret_key="x" * 40,
        cookie_secure=True,
        cors_origins="https://replog.vercel.app/",
    )
    monkeypatch.setattr(main, "settings", production)

    main._validate_production_config()
