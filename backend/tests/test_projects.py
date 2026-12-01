import io
import zipfile
from datetime import UTC, datetime, timedelta

import httpx
import pytest

from app.modules.google import client as crypto
from app.modules.projects import service
from app.modules.projects import summarize as s
from app.modules.projects.whatsapp import WhatsAppError, parse, read_export

pytestmark = pytest.mark.usefixtures("bypass_auth")

IOS = """‎[11/30/25, 9:41:02 AM] Alice: Deploy is done
[11/30/25, 9:45:10 AM] Bob: Great, I'll check
the dashboards later
‎[11/30/25, 9:50:00 AM] Alice: ‎image omitted
[11/30/25, 10:00:00 AM] Messages and calls are end-to-end encrypted.
"""
ANDROID = """30.11.2025, 21:05 - Alice created group "Ops"
30.11.2025, 21:06 - Alice: Привет всем
30.11.2025, 21:07 - Bob: Hi: what's the plan?
"""
ANDROID_US = "11/30/25, 9:05 PM - Carol: hey\n11/30/25, 9:06 PM - Carol: hey\n"


def test_parse_ios_with_continuation_and_system_lines():
    msgs = parse(IOS)
    assert [m.author for m in msgs] == ["Alice", "Bob", "Alice"]
    assert msgs[1].text == "Great, I'll check\nthe dashboards later"
    # 9:41 AM Austin (CST, UTC-6) -> 15:41 UTC
    assert msgs[0].sent_at == datetime(2025, 11, 30, 15, 41, 2, tzinfo=UTC)
    assert parse(IOS)[0].external_id == msgs[0].external_id  # stable across re-imports


def test_parse_android_day_first_and_us_pm():
    msgs = parse(ANDROID)
    assert [(m.author, m.text) for m in msgs] == [
        ("Alice", "Привет всем"),
        ("Bob", "Hi: what's the plan?"),
    ]
    assert msgs[0].sent_at.astimezone(service.TZ).hour == 21
    us = parse(ANDROID_US)
    assert us[0].sent_at.astimezone(service.TZ).hour == 21
    assert us[0].external_id != us[1].external_id  # same text, same minute: both kept


def test_zip_and_garbage():
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr("_chat.txt", IOS)
    assert "Deploy is done" in read_export(buf.getvalue())
    with pytest.raises(WhatsAppError):
        parse("hello\nworld")


@pytest.fixture
def fake_summary(monkeypatch):
    calls: list[dict] = []

    async def fake(project, description, reader, period, chat, omitted):
        calls.append(dict(project=project, chat=chat, omitted=omitted))
        return s.SummaryResult(
            data={
                "headline": f"{chat.count(chr(10)) + 1} messages",
                "summary": ["x"],
                "decisions": [],
                "action_items": [{"owner": "Bob", "task": "check dashboards", "due": ""}],
                "open_questions": [],
                "for_me": [],
            },
            model="test-model",
        )

    monkeypatch.setattr(s, "summarize", fake)
    return calls


async def test_whatsapp_project_flow(client, fake_summary):
    p = (await client.post("/projects", json={"name": "Ops", "description": "infra"})).json()
    src = (
        await client.post(
            f"/projects/{p['id']}/sources", json={"kind": "whatsapp", "name": "Ops group"}
        )
    ).json()
    recent = datetime.now(service.TZ) - timedelta(hours=3)
    text = f"[{recent:%m/%d/%y, %I:%M:%S %p}] Alice: Deploy is done\n"
    r = await client.post(f"/projects/sources/{src['id']}/whatsapp", content=text.encode())
    assert r.json() == {"total": 1, "new": 1}
    r = await client.post(f"/projects/sources/{src['id']}/whatsapp", content=text.encode())
    assert r.json() == {"total": 1, "new": 0}  # re-upload: no duplicates
    assert (
        await client.post(f"/projects/sources/{src['id']}/whatsapp", content=b"nope")
    ).status_code == 400

    d = (await client.post(f"/projects/{p['id']}/digest")).json()
    assert d["message_count"] == 1 and d["summary"]["headline"] == "1 messages"
    assert "(Ops group) Alice: Deploy is done" in fake_summary[0]["chat"]
    # nothing new since: an empty digest, no model call
    d2 = (await client.post(f"/projects/{p['id']}/digest")).json()
    assert d2["message_count"] == 0 and d2["summary"] is None and len(fake_summary) == 1
    # explicit look-back re-reads the window
    d3 = (await client.post(f"/projects/{p['id']}/digest", params={"days": 1})).json()
    assert d3["message_count"] == 1

    detail = (await client.get(f"/projects/{p['id']}")).json()
    assert detail["sources"][0]["messages"] == 1
    assert len(detail["digests"]) == 3 and detail["latest"]["id"] == d3["id"]
    assert (await client.delete(f"/projects/{p['id']}")).status_code == 204
    assert (await client.get(f"/projects/{p['id']}")).status_code == 404


def graph_transport(calls: list[str]) -> httpx.MockTransport:
    now = datetime.now(UTC)

    def iso(dt: datetime) -> str:
        return dt.strftime("%Y-%m-%dT%H:%M:%S.000Z")

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req.url.path)
        if req.url.host == "login.microsoftonline.com":
            return httpx.Response(
                200, json={"access_token": "at", "expires_in": 3600, "refresh_token": "rt2"}
            )
        path = req.url.path
        if path.endswith("/me"):
            return httpx.Response(200, json={"displayName": "Me", "mail": "me@corp.com"})
        if path.endswith("/me/chats"):
            chat = {
                "id": "19:abc",
                "topic": None,
                "chatType": "group",
                "members": [{"displayName": "Me"}, {"displayName": "Dana"}],
            }
            return httpx.Response(200, json={"value": [chat]})
        if "/chats/" in path and path.endswith("/messages"):
            msgs = [
                {
                    "id": "2",
                    "messageType": "message",
                    "createdDateTime": iso(now - timedelta(hours=1)),
                    "from": {"user": {"displayName": "Dana"}},
                    "body": {"contentType": "html", "content": "<p>Release at <b>3pm</b></p>"},
                },
                {
                    "id": "1",
                    "messageType": "systemEventMessage",
                    "createdDateTime": iso(now - timedelta(hours=2)),
                    "body": {"content": ""},
                },
                {
                    "id": "0",
                    "messageType": "message",
                    "createdDateTime": iso(now - timedelta(days=5)),
                    "from": {"user": {"displayName": "Dana"}},
                    "body": {"contentType": "text", "content": "old"},
                },
            ]
            return httpx.Response(200, json={"value": msgs})
        return httpx.Response(404, json={"error": {"message": "nope"}})

    return httpx.MockTransport(handler)


async def test_teams_project_and_daily(client, monkeypatch, fake_summary):
    from app.db import SessionLocal
    from app.modules.projects.models import MicrosoftAccount

    calls: list[str] = []
    monkeypatch.setattr(
        service, "http_client", lambda: httpx.AsyncClient(transport=graph_transport(calls))
    )
    assert (await client.get("/microsoft/conversations")).status_code == 409
    me = (await client.get("/auth/me")).json()
    async with SessionLocal() as db:
        db.add(
            MicrosoftAccount(
                user_id=me["id"], refresh_token_enc=crypto.encrypt("rt"), scopes="Chat.Read"
            )
        )
        await db.commit()

    convs = (await client.get("/microsoft/conversations")).json()
    assert convs == [{"id": "19:abc", "name": "Dana", "type": "group"}]
    p = (await client.post("/projects", json={"name": "Work"})).json()
    await client.post(
        f"/projects/{p['id']}/sources",
        json={"kind": "teams_chat", "name": "Dana", "external_id": "19:abc"},
    )
    d = (await client.post(f"/projects/{p['id']}/digest")).json()
    assert d["message_count"] == 1  # system message and the 5-day-old one skipped
    assert "Dana: Release at 3pm" in fake_summary[-1]["chat"]
    async with SessionLocal() as db:  # rotated refresh token was stored
        acc = await db.get(MicrosoftAccount, me["id"])
        assert crypto.decrypt(acc.refresh_token_enc) == "rt2"

    # daily tick: only at 4 AM Austin time, once per day
    async with SessionLocal() as db:
        three_am = datetime(2026, 12, 2, 3, 5, tzinfo=service.TZ)
        assert await service.daily(db, three_am) == 0
        four_am = datetime(2026, 12, 2, 4, 5, tzinfo=service.TZ)
        assert await service.daily(db, four_am) >= 1
        assert await service.daily(db, four_am) == 0

    await client.delete(f"/projects/{p['id']}")
    await client.post("/microsoft/disconnect")
