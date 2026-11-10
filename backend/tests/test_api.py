import pytest

from app.config import Settings


async def test_health(client):
    r = await client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok", "db": "ok"}


async def test_me_unauthenticated(client):
    assert (await client.get("/auth/me")).status_code == 401


async def test_me_with_dev_bypass(client, bypass_auth):
    r = await client.get("/auth/me")
    assert r.status_code == 200
    assert r.json()["email"] == "owner@example.com"


async def test_defer_task(client, bypass_auth):
    r = await client.post("/system/echo", json={"message": "hi"})
    assert r.status_code == 200
    assert r.json()["job_id"] > 0


def test_prod_rejects_insecure_config():
    with pytest.raises(ValueError):
        Settings(env="prod", secret_key="change-me")
    with pytest.raises(ValueError):
        Settings(
            env="prod",
            secret_key="x" * 40,
            dev_auth_bypass=True,
            allowed_email="a@b.c",
            google_client_id="id",
            google_client_secret="s",
        )
