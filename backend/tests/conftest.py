"""Tests run against a real Postgres: a separate `<db>_test` database is created and migrated.

Env must point DATABASE_URL at a server where the user may CREATE DATABASE
(docker compose `test` service or the CI postgres service).
"""

import os

import psycopg
import pytest

_base = os.environ.get("DATABASE_URL", "postgresql+asyncpg://lifeos:lifeos@db:5432/lifeos")
_prefix, _, _dbname = _base.rpartition("/")
TEST_DB = f"{_dbname}_test"
os.environ["DATABASE_URL"] = f"{_prefix}/{TEST_DB}"
os.environ.update(ENV="dev", ALLOWED_EMAIL="owner@example.com", DEV_AUTH_BYPASS="false")


def _create_test_db() -> None:
    admin_dsn = _base.replace("postgresql+asyncpg://", "postgresql://", 1)
    with psycopg.connect(admin_dsn, autocommit=True) as conn:
        conn.execute(f'DROP DATABASE IF EXISTS "{TEST_DB}" WITH (FORCE)')
        conn.execute(f'CREATE DATABASE "{TEST_DB}"')


def _migrate() -> None:
    from alembic.config import Config

    from alembic import command

    command.upgrade(Config("alembic.ini"), "head")


_create_test_db()
_migrate()


@pytest.fixture
async def client():
    import httpx

    from app.main import app
    from app.tasks import task_app

    async with task_app.open_async():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as c:
            yield c


@pytest.fixture
def bypass_auth(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "dev_auth_bypass", True)


@pytest.fixture(autouse=True)
def _fresh_google_tokens():
    from app.modules.google import client as google

    google._TOKENS.clear()
