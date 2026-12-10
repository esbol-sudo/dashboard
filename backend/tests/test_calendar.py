import json
from datetime import UTC, datetime

import httpx
import pytest

from app.modules.google import client as google

pytestmark = pytest.mark.usefixtures("bypass_auth")

CALS = [
    {
        "id": "me@x",
        "summary": "Me",
        "primary": True,
        "accessRole": "owner",
        "backgroundColor": "#111111",
    },
    {"id": "work", "summary": "Work", "selected": True, "accessRole": "writer"},
    {"id": "holidays", "summary": "Holidays", "accessRole": "reader"},
]
NOW = datetime(2026, 11, 16, 12, 0, tzinfo=UTC)
WEEK = {"start": "2026-11-16T00:00:00-06:00", "end": "2026-11-23T00:00:00-06:00"}


class FakeGoogle:
    """A stateful Google Calendar: events per calendar, and a log of calls."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict | None]] = []
        self.events: dict[str, dict[str, dict]] = {
            "me@x": {
                "s1": {
                    "id": "s1",
                    "summary": "Standup",
                    "status": "confirmed",
                    "start": {"dateTime": "2026-11-16T09:00:00-06:00"},
                    "end": {"dateTime": "2026-11-16T09:15:00-06:00"},
                    "hangoutLink": "https://meet/x",
                },
                "gone": {
                    "id": "gone",
                    "status": "cancelled",
                    "start": {"date": "2026-11-16"},
                    "end": {"date": "2026-11-17"},
                },
            },
            "work": {
                "w1": {
                    "id": "w1",
                    "summary": "Offsite",
                    "start": {"date": "2026-11-18"},
                    "end": {"date": "2026-11-20"},
                },
                "wl": {
                    "id": "wl",
                    "eventType": "workingLocation",
                    "start": {"date": "2026-11-17"},
                    "end": {"date": "2026-11-18"},
                },
            },
            "holidays": {
                "h1": {
                    "id": "h1",
                    "summary": "Thanksgiving",
                    "start": {"date": "2026-11-26"},
                    "end": {"date": "2026-11-27"},
                }
            },
        }
        self.n = 0

    def handler(self, req: httpx.Request) -> httpx.Response:
        is_json = req.headers.get("content-type", "").startswith("application/json")
        body = json.loads(req.content) if is_json else None
        self.calls.append((req.method, req.url.path, body))
        if req.url.host == "oauth2.googleapis.com":
            return httpx.Response(200, json={"access_token": "at", "expires_in": 3600})
        path = req.url.path
        if path.endswith("/calendarList"):
            return httpx.Response(200, json={"items": CALS})
        cal = path.split("/calendars/")[1].split("/")[0].replace("%40", "@")
        evs = self.events.setdefault(cal, {})
        if path.endswith("/events") and req.method == "GET":
            return httpx.Response(200, json={"items": list(evs.values())})
        if path.endswith("/events") and req.method == "POST":
            self.n += 1
            ev = {"id": f"new{self.n}", **(body or {}), "htmlLink": f"https://cal/new{self.n}"}
            evs[ev["id"]] = ev
            return httpx.Response(200, json=ev)
        eid = path.rsplit("/", 1)[1]
        if eid not in evs:
            return httpx.Response(404, json={"error": {"message": "Not Found"}})
        if req.method == "PATCH":
            assert body is not None
            for k, v in body.items():
                evs[eid][k] = (
                    {kk: vv for kk, vv in v.items() if vv is not None} if isinstance(v, dict) else v
                )
            return httpx.Response(200, json=evs[eid])
        if req.method == "DELETE":
            del evs[eid]
            return httpx.Response(204)
        return httpx.Response(404)


async def _me(client) -> int:
    return (await client.get("/auth/me")).json()["id"]


async def _wipe(uid: int) -> None:
    from sqlalchemy import delete

    from app.db import SessionLocal
    from app.modules.calendar.models import CalendarEvent
    from app.modules.google.models import GoogleAccount

    async with SessionLocal() as db:
        await db.execute(delete(CalendarEvent).where(CalendarEvent.user_id == uid))
        await db.execute(delete(GoogleAccount).where(GoogleAccount.user_id == uid))
        await db.commit()


async def _sync(uid: int) -> None:
    from app.db import SessionLocal
    from app.modules.calendar.sync import sync_user

    async with SessionLocal() as db:
        assert await sync_user(db, uid, now=NOW)


@pytest.fixture
async def fake(client, monkeypatch):
    from app.db import SessionLocal
    from app.modules.calendar import sync
    from app.modules.google.models import GoogleAccount

    g = FakeGoogle()
    monkeypatch.setattr(
        sync, "_http", lambda: httpx.AsyncClient(transport=httpx.MockTransport(g.handler))
    )
    uid = await _me(client)
    await _wipe(uid)
    async with SessionLocal() as db:
        db.add(
            GoogleAccount(
                user_id=uid,
                email="a@b.c",
                refresh_token_enc=google.encrypt("rt"),
                scopes=" ".join(["openid", *google.CALENDAR_SCOPES]),
                calendar_ids=None,
            )
        )
        await db.commit()
    await _sync(uid)
    yield g
    await _wipe(uid)


async def test_works_without_google(client):
    uid = await _me(client)
    await _wipe(uid)
    cals = (await client.get("/calendar/calendars")).json()
    assert [c["id"] for c in cals] == ["lifeos"]
    assert (await client.get("/calendar/sync")).json()["connected"] is False

    r = await client.post(
        "/calendar/events",
        json={
            "title": "Gym",
            "start": "2026-11-17T07:00:00-06:00",
            "end": "2026-11-17T08:00:00-06:00",
            "color": "green",
        },
    )
    assert r.status_code == 201, r.text
    ev = r.json()
    assert ev["sync"] == "local" and ev["color"] == "green" and ev["calendar_id"] == "lifeos"

    r = await client.patch(
        f"/calendar/events/{ev['id']}",
        json={"start": "2026-11-17T09:00:00-06:00", "end": "2026-11-17T10:30:00-06:00"},
    )
    assert r.status_code == 200
    assert datetime.fromisoformat(r.json()["start"]) == datetime.fromisoformat(
        "2026-11-17T09:00:00-06:00"
    )
    listed = (await client.get("/calendar/events", params=WEEK)).json()
    assert [e["title"] for e in listed] == ["Gym"]

    # all-day: inclusive end_date in, exclusive end out
    r = await client.post(
        "/calendar/events",
        json={
            "title": "Trip",
            "all_day": True,
            "start_date": "2026-11-20",
            "end_date": "2026-11-21",
        },
    )
    assert r.json()["end"] == "2026-11-22"
    bad = {"title": "x", "start": "2026-11-18T10:00:00Z", "end": "2026-11-18T09:00:00Z"}
    assert (await client.post("/calendar/events", json=bad)).status_code == 422
    work = {"calendar_id": "work", "title": "x", "all_day": True, "start_date": "2026-11-20"}
    assert (await client.post("/calendar/events", json=work)).status_code == 409

    assert (await client.delete(f"/calendar/events/{ev['id']}")).status_code == 204
    assert len((await client.get("/calendar/events", params=WEEK)).json()) == 1


async def test_pull_from_google(client, fake):
    cals = (await client.get("/calendar/calendars")).json()
    assert [c["id"] for c in cals][:2] == ["lifeos", "me@x"]  # then primary first
    shown = {c["id"]: c["shown"] for c in cals}
    assert shown == {"lifeos": True, "me@x": True, "work": True, "holidays": False}

    ev = (await client.get("/calendar/events", params=WEEK)).json()
    # cancelled and working-location entries are dropped
    assert {e["title"] for e in ev} == {"Standup", "Offsite"}
    standup = next(e for e in ev if e["title"] == "Standup")
    assert standup["meet_url"] == "https://meet/x" and standup["color"] == "#111111"
    assert standup["sync"] == "synced" and standup["editable"] is True

    # show only holidays: the others leave LifeOS, holidays arrive read-only
    assert (await client.put("/calendar/selection", json={"ids": ["holidays"]})).status_code == 204
    rng = {"start": "2026-11-23T00:00:00-06:00", "end": "2026-11-30T00:00:00-06:00"}
    ev = (await client.get("/calendar/events", params=rng)).json()
    assert [(e["title"], e["editable"]) for e in ev] == [("Thanksgiving", False)]
    assert (await client.delete(f"/calendar/events/{ev[0]['id']}")).status_code == 403
    assert len((await client.get("/calendar/events", params=WEEK)).json()) == 0

    too_long = {"start": "2026-01-01T00:00:00Z", "end": "2026-06-01T00:00:00Z"}
    assert (await client.get("/calendar/events", params=too_long)).status_code == 422


async def test_push_to_google(client, fake):
    uid = await _me(client)
    r = await client.post(
        "/calendar/events",
        json={
            "calendar_id": "primary",
            "title": "Interview: Acme",
            "start": "2026-11-18T10:00:00-06:00",
            "end": "2026-11-18T11:00:00-06:00",
        },
    )
    assert r.status_code == 201, r.text
    ev = r.json()
    assert ev["calendar_id"] == "me@x" and ev["sync"] == "pending"
    assert (await client.get("/calendar/sync")).json()["pending"] == 1

    await _sync(uid)
    post = [c for c in fake.calls if c[0] == "POST" and c[1].endswith("/events")][-1]
    assert post[2]["summary"] == "Interview: Acme"
    assert "dateTime" in post[2]["start"] and "date" not in post[2]["start"]
    gid = next(k for k, v in fake.events["me@x"].items() if v.get("summary") == "Interview: Acme")
    listed = (await client.get("/calendar/events", params=WEEK)).json()
    mine = next(e for e in listed if e["id"] == ev["id"])
    assert mine["sync"] == "synced" and mine["url"] == f"https://cal/{gid}"
    assert sum(e["title"] == "Interview: Acme" for e in listed) == 1  # no duplicate on pull

    # edit → PATCH in Google
    r = await client.patch(f"/calendar/events/{ev['id']}", json={"title": "Interview: Acme #2"})
    assert r.json()["sync"] == "pending"
    await _sync(uid)
    assert fake.events["me@x"][gid]["summary"] == "Interview: Acme #2"

    # a change made in Google comes back
    fake.events["me@x"][gid]["summary"] = "Renamed in Google"
    await _sync(uid)
    listed = (await client.get("/calendar/events", params=WEEK)).json()
    assert any(e["title"] == "Renamed in Google" for e in listed)

    # move to another calendar: delete there, create here
    r = await client.patch(f"/calendar/events/{ev['id']}", json={"calendar_id": "work"})
    assert r.status_code == 200 and r.json()["calendar_id"] == "work"
    await _sync(uid)
    assert gid not in fake.events["me@x"]
    assert any(v.get("summary") == "Renamed in Google" for v in fake.events["work"].values())

    # delete → tombstone → DELETE in Google
    assert (await client.delete(f"/calendar/events/{ev['id']}")).status_code == 204
    assert all(
        e["id"] != ev["id"] for e in (await client.get("/calendar/events", params=WEEK)).json()
    )
    await _sync(uid)
    assert not any(v.get("summary") == "Renamed in Google" for v in fake.events["work"].values())
    assert (await client.get("/calendar/sync")).json()["pending"] == 0

    ro = {"calendar_id": "holidays", "title": "x", "all_day": True, "start_date": "2026-11-20"}
    assert (await client.post("/calendar/events", json=ro)).status_code == 403


async def test_deleted_in_google_disappears(client, fake):
    uid = await _me(client)
    assert any(
        e["title"] == "Standup" for e in (await client.get("/calendar/events", params=WEEK)).json()
    )
    del fake.events["me@x"]["s1"]
    await _sync(uid)
    assert all(
        e["title"] != "Standup" for e in (await client.get("/calendar/events", params=WEEK)).json()
    )


async def test_sync_error_is_reported(client, fake, monkeypatch):
    from app.modules.calendar import sync

    def revoked(req: httpx.Request) -> httpx.Response:
        return httpx.Response(400, text="invalid_grant")

    monkeypatch.setattr(
        sync, "_http", lambda: httpx.AsyncClient(transport=httpx.MockTransport(revoked))
    )
    google._TOKENS.clear()
    st = (await client.post("/calendar/sync")).json()
    assert st["connected"] is True and "reconnect" in st["error"]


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
