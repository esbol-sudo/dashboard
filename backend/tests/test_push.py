from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.modules.google import client as google
from app.modules.push import service

pytestmark = pytest.mark.usefixtures("bypass_auth")

SUB = {
    "endpoint": "https://web.push.apple.com/abc",
    "keys": {"p256dh": "BPk", "auth": "au"},
    "user_agent": "iPhone",
}


@pytest.fixture
def pushes(monkeypatch):
    """Capture pushes instead of calling Apple/Google; `status` controls the answer."""
    sent: list[dict] = []
    state = {"status": None}

    def fake(sub, payload, key, ttl):
        sent.append({"endpoint": sub.endpoint, "payload": payload, "ttl": ttl})
        return state["status"]

    monkeypatch.setattr(service, "_send_one", fake)
    return sent, state


async def _reset(client):
    from sqlalchemy import delete

    from app.db import SessionLocal
    from app.modules.push.models import PushPrefs, PushSent, PushSubscription

    async with SessionLocal() as db:
        for m in (PushSubscription, PushPrefs, PushSent):
            await db.execute(delete(m))
        await db.commit()


async def test_config_subscribe_and_test(client, pushes):
    sent, state = pushes
    await _reset(client)
    c1 = (await client.get("/push/config")).json()
    c2 = (await client.get("/push/config")).json()
    assert c1["public_key"] == c2["public_key"] and len(c1["public_key"]) == 87
    assert c1["devices"] == 0 and c1["prefs"]["calendar_minutes"] == 10

    assert (await client.post("/push/subscribe", json=SUB)).status_code == 204
    assert (await client.post("/push/subscribe", json=SUB)).status_code == 204  # idempotent
    assert (await client.get("/push/config")).json()["devices"] == 1

    r = await client.post("/push/test")
    assert r.json() == {"delivered": 1} and "Notifications work" in sent[-1]["payload"]

    state["status"] = 410  # device gone: forgotten
    assert (await client.post("/push/test")).status_code == 409
    assert (await client.get("/push/config")).json()["devices"] == 0


async def test_prefs(client):
    r = await client.put("/push/prefs", json={"calendar": False, "calendar_minutes": 30})
    assert r.status_code == 200
    p = (await client.get("/push/config")).json()["prefs"]
    assert p["calendar"] is False and p["calendar_minutes"] == 30 and p["habits"] is True
    assert (await client.put("/push/prefs", json={"calendar_minutes": 0})).status_code == 422
    await client.put("/push/prefs", json={})


async def test_timer_token(client, pushes):
    from app.db import SessionLocal
    from app.modules.push.models import PushPrefs

    sent, _ = pushes
    await _reset(client)
    await client.post("/push/subscribe", json=SUB)
    me = (await client.get("/auth/me")).json()
    at = (datetime.now(UTC) + timedelta(minutes=30)).isoformat()
    body = {"at": at, "title": "Focus block done", "body": "Take a break"}
    assert (await client.put("/push/timer", json=body)).status_code == 204
    too_far = {**body, "at": (datetime.now(UTC) + timedelta(hours=5)).isoformat()}
    assert (await client.put("/push/timer", json=too_far)).status_code == 422

    async with SessionLocal() as db:
        row = await db.get(PushPrefs, me["id"])
        token = row.timer_token
        assert token and row.timer_job_id
        assert await service.fire_timer(db, me["id"], "stale", "x", "y") == 0
        assert await service.fire_timer(db, me["id"], token, "Focus block done", "b") == 1
        assert await service.fire_timer(db, me["id"], token, "again", "b") == 0  # one-shot
    assert "Focus block done" in sent[-1]["payload"]

    await client.put("/push/timer", json=body)
    assert (await client.delete("/push/timer")).status_code == 204
    async with SessionLocal() as db:
        assert (await db.get(PushPrefs, me["id"], populate_existing=True)).timer_token is None


async def test_evening_habits_reminder_once(client, pushes):
    from app.db import SessionLocal

    sent, _ = pushes
    await _reset(client)
    await client.post("/push/subscribe", json=SUB)
    h = await client.post("/dashboard/habits", json={"name": "Read 20 min", "color": "blue"})
    hid = h.json()["id"]
    evening = datetime(2026, 11, 18, 2, 5, tzinfo=UTC)  # 20:05 in Austin (CST)
    async with SessionLocal() as db:
        assert await service.daily_reminders(db, evening) == 1
        assert await service.daily_reminders(db, evening) == 0  # deduped
    assert "Read 20 min" in sent[-1]["payload"]
    await client.delete(f"/dashboard/habits/{hid}")


async def test_calendar_reminder(client, pushes, monkeypatch):
    from app.db import SessionLocal
    from app.modules.calendar import router as cal_router
    from app.modules.google.models import GoogleAccount

    sent, _ = pushes
    await _reset(client)
    await client.post("/push/subscribe", json=SUB)
    now = datetime(2026, 11, 18, 15, 0, tzinfo=UTC)
    soon = (now + timedelta(minutes=8)).isoformat()

    def handler(req: httpx.Request) -> httpx.Response:
        if req.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        if req.url.path.endswith("/calendarList"):
            return httpx.Response(200, json={"items": [{"id": "me", "primary": True}]})
        return httpx.Response(
            200,
            json={
                "items": [
                    {
                        "id": "e1",
                        "summary": "Interview: Acme",
                        "start": {"dateTime": soon},
                        "end": {"dateTime": soon},
                        "status": "confirmed",
                    },
                    {"id": "e2", "summary": "Holiday", "start": {"date": "2026-11-18"}},
                ]
            },
        )

    monkeypatch.setattr(
        cal_router, "_http", lambda: httpx.AsyncClient(transport=httpx.MockTransport(handler))
    )
    me = (await client.get("/auth/me")).json()
    async with SessionLocal() as db:
        await db.merge(
            GoogleAccount(
                user_id=me["id"],
                refresh_token_enc=google.encrypt("rt"),
                scopes=" ".join(google.CALENDAR_SCOPES),
            )
        )
        await db.commit()
        assert await service.calendar_reminders(db, now) == 1
        assert await service.calendar_reminders(db, now) == 0
        await db.delete(await db.get(GoogleAccount, me["id"]))
        await db.commit()
    assert "Interview: Acme" in sent[-1]["payload"] and "in 8 min" in sent[-1]["payload"]
