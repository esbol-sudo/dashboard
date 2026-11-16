import json

import httpx
import pytest

from app.modules.resumes import google

pytestmark = pytest.mark.usefixtures("bypass_auth")

CALS = [
    {
        "id": "me@x",
        "summary": "Me",
        "primary": True,
        "accessRole": "owner",
        "backgroundColor": "#111",
    },
    {"id": "work", "summary": "Work", "selected": True, "accessRole": "writer"},
    {"id": "holidays", "summary": "Holidays", "accessRole": "reader"},
]


def transport(calls: list[tuple[str, str, dict | None]]) -> httpx.MockTransport:
    def handler(req: httpx.Request) -> httpx.Response:
        is_json = req.headers.get("content-type", "").startswith("application/json")
        body = json.loads(req.content) if is_json else None
        calls.append((req.method, req.url.path, body))
        if req.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        path = req.url.path
        if path.endswith("/calendarList"):
            return httpx.Response(200, json={"items": CALS})
        if path.endswith("/events") and req.method == "GET":
            cal = path.split("/calendars/")[1].split("/")[0]
            items = [
                {
                    "id": f"{cal}-1",
                    "summary": "Standup",
                    "status": "confirmed",
                    "start": {"dateTime": "2026-11-16T09:00:00-06:00"},
                    "end": {"dateTime": "2026-11-16T09:15:00-06:00"},
                    "hangoutLink": "https://meet/x",
                },
                {
                    "id": f"{cal}-2",
                    "status": "cancelled",
                    "start": {"date": "2026-11-16"},
                    "end": {"date": "2026-11-17"},
                },
            ]
            return httpx.Response(200, json={"items": items})
        if path.endswith("/events") and req.method == "POST":
            return httpx.Response(200, json={"id": "new1", **body, "htmlLink": "https://cal/new1"})
        if req.method == "DELETE":
            return httpx.Response(204)
        return httpx.Response(404)

    return httpx.MockTransport(handler)


@pytest.fixture
async def connected(client, monkeypatch):
    from app.db import SessionLocal
    from app.modules.calendar import router as cal_router
    from app.modules.resumes.models import GoogleAccount

    calls: list = []
    monkeypatch.setattr(cal_router, "_http", lambda: httpx.AsyncClient(transport=transport(calls)))
    me = (await client.get("/auth/me")).json()
    async with SessionLocal() as db:
        await db.merge(
            GoogleAccount(
                user_id=me["id"],
                email="a@b.c",
                refresh_token_enc=google.encrypt("rt"),
                scopes=" ".join(["openid", google.DRIVE_SCOPE, *google.CALENDAR_SCOPES]),
                calendar_ids=None,
            )
        )
        await db.commit()
    yield calls
    async with SessionLocal() as db:
        acc = await db.get(GoogleAccount, me["id"])
        if acc:
            await db.delete(acc)
            await db.commit()


async def test_not_connected(client):
    assert (await client.get("/calendar/calendars")).status_code == 409
    assert (await client.get("/google/status")).json()["calendar"] is False


async def test_calendars_selection_and_events(client, connected):
    assert (await client.get("/google/status")).json()["calendar"] is True
    cals = (await client.get("/calendar/calendars")).json()
    assert [c["id"] for c in cals][0] == "me@x"  # primary first
    shown = {c["id"]: c["shown"] for c in cals}
    assert shown == {"me@x": True, "work": True, "holidays": False}  # Google's defaults
    assert {c["id"]: c["writable"] for c in cals}["holidays"] is False

    rng = {"start": "2026-11-16T00:00:00-06:00", "end": "2026-11-23T00:00:00-06:00"}
    ev = (await client.get("/calendar/events", params=rng)).json()
    assert {e["id"] for e in ev} == {"me@x-1", "work-1"}  # cancelled dropped
    assert ev[0]["meet_url"] == "https://meet/x" and ev[0]["all_day"] is False

    assert (await client.put("/calendar/selection", json={"ids": ["holidays"]})).status_code == 204
    ev = (await client.get("/calendar/events", params=rng)).json()
    assert {e["calendar_id"] for e in ev} == {"holidays"}
    too_long = {"start": "2026-01-01T00:00:00Z", "end": "2026-06-01T00:00:00Z"}
    assert (await client.get("/calendar/events", params=too_long)).status_code == 422


async def test_create_and_delete(client, connected):
    r = await client.post(
        "/calendar/events",
        json={
            "title": "Interview: Acme",
            "start": "2026-11-18T10:00:00-06:00",
            "end": "2026-11-18T11:00:00-06:00",
        },
    )
    assert r.status_code == 201, r.text
    assert r.json()["calendar_id"] == "me@x"  # "primary" resolved
    post = [c for c in connected if c[0] == "POST" and c[1].endswith("/events")][-1]
    assert post[2]["start"] == {"dateTime": "2026-11-18T10:00:00-06:00"}

    r = await client.post(
        "/calendar/events",
        json={"calendar_id": "work", "title": "Off", "all_day": True, "start_date": "2026-11-20"},
    )
    assert r.status_code == 201
    post = [c for c in connected if c[0] == "POST" and c[1].endswith("/events")][-1]
    assert post[2]["end"] == {"date": "2026-11-21"}  # exclusive end

    ro = {"calendar_id": "holidays", "title": "x", "all_day": True, "start_date": "2026-11-20"}
    assert (await client.post("/calendar/events", json=ro)).status_code == 403
    bad = {"title": "x", "start": "2026-11-18T10:00:00", "end": "2026-11-18T09:00:00"}
    assert (await client.post("/calendar/events", json=bad)).status_code == 422

    r = await client.delete("/calendar/events", params={"calendar_id": "work", "event_id": "new1"})
    assert r.status_code == 204


def test_disabled_api_message():
    r = httpx.Response(
        403,
        json={
            "error": {
                "code": 403,
                "message": "Google Calendar API has not been used in project 1 before.",
                "details": [{"reason": "SERVICE_DISABLED"}],
            }
        },
    )
    msg = google.Calendar("rt", httpx.AsyncClient())._explain(r)
    assert "not enabled" in msg and "Console" in msg
