"""Web Push: VAPID key management, sending, and the scheduled reminders.

The VAPID key pair is generated on first use and stored encrypted in the DB, so there's
nothing to configure. pywebpush is synchronous (requests), so sends run in a thread.
"""

import asyncio
import base64
import json
import logging
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.modules.push.models import AppSecret, PushPrefs, PushSent, PushSubscription
from app.modules.resumes import google

log = logging.getLogger("app.push")

VAPID_NAME = "vapid_private_pem"
DEFAULT_PREFS: dict[str, Any] = {
    "timer": True,  # focus block / break finished
    "calendar": True,  # before calendar events
    "calendar_minutes": 10,
    "morning": True,  # 8:00 summary: new jobs, follow-ups, tasks due
    "habits": True,  # 20:00 reminder for unfinished habits
}
DEFAULT_TZ = "America/Chicago"


@dataclass
class Vapid:
    key: Vapid02
    public_key: str  # base64url uncompressed point, for PushManager.subscribe


def _b64url(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


async def vapid(db: AsyncSession) -> Vapid:
    row = await db.get(AppSecret, VAPID_NAME)
    if row is None:
        pem = (
            ec.generate_private_key(ec.SECP256R1())
            .private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.PKCS8,
                serialization.NoEncryption(),
            )
            .decode()
        )
        stmt = insert(AppSecret).values(name=VAPID_NAME, value_enc=google.encrypt(pem))
        await db.execute(stmt.on_conflict_do_nothing())  # two first requests at once
        await db.commit()
        row = await db.get(AppSecret, VAPID_NAME, populate_existing=True)
        assert row is not None
    key = Vapid02.from_pem(google.decrypt(row.value_enc).encode())
    point = key.public_key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return Vapid(key=key, public_key=_b64url(point))


async def prefs_of(db: AsyncSession, user_id: int) -> dict[str, Any]:
    row = await db.get(PushPrefs, user_id)
    return {**DEFAULT_PREFS, **(row.prefs if row else {})}


def _send_one(sub: PushSubscription, payload: str, key: Vapid02, ttl: int) -> int | None:
    """Returns an HTTP status when the push service rejected the message."""
    try:
        webpush(
            {"endpoint": sub.endpoint, "keys": {"p256dh": sub.p256dh, "auth": sub.auth}},
            data=payload,
            vapid_private_key=key,
            vapid_claims={"sub": f"mailto:{settings.allowed_email or 'admin@localhost'}"},
            ttl=ttl,
            timeout=10,
            headers={"Urgency": "high"},
        )
        return None
    except WebPushException as e:
        return e.response.status_code if e.response is not None else 0


async def send(
    db: AsyncSession,
    user_id: int,
    title: str,
    body: str,
    url: str = "/",
    tag: str | None = None,
    ttl: int = 3600,
) -> int:
    """Push to every device of the user. Returns how many accepted it."""
    subs = list(
        await db.scalars(select(PushSubscription).where(PushSubscription.user_id == user_id))
    )
    if not subs:
        return 0
    v = await vapid(db)
    payload = json.dumps({"title": title, "body": body, "url": url, "tag": tag})
    results = await asyncio.gather(
        *(asyncio.to_thread(_send_one, s, payload, v.key, ttl) for s in subs)
    )
    ok = 0
    for s, status in zip(subs, results, strict=True):
        if status is None:
            ok += 1
        elif status in (404, 410):  # unsubscribed / expired: forget the device
            await db.delete(s)
        else:
            log.warning("push to %s… failed: %s", s.endpoint[:40], status)
    await db.commit()
    return ok


async def once(db: AsyncSession, key: str) -> bool:
    """True the first time a key is seen (dedupe for reminders)."""
    res = await db.execute(insert(PushSent).values(key=key).on_conflict_do_nothing())
    await db.commit()
    return bool(res.rowcount)  # type: ignore[attr-defined]


async def user_tz(db: AsyncSession, user_id: int) -> ZoneInfo:
    from app.modules.jobs.models import SearchProfile

    tz = await db.scalar(select(SearchProfile.timezone).where(SearchProfile.user_id == user_id))
    try:
        return ZoneInfo(tz or DEFAULT_TZ)
    except (KeyError, ValueError):
        return ZoneInfo(DEFAULT_TZ)


async def subscribed_users(db: AsyncSession) -> list[int]:
    return list(await db.scalars(select(PushSubscription.user_id).distinct()))


# ------------------------------------------------------------------ reminders


async def calendar_reminders(db: AsyncSession, now: datetime | None = None) -> int:
    """Push before calendar events start (default 10 minutes)."""
    from app.modules.calendar import router as cal_router
    from app.modules.resumes.models import GoogleAccount

    now = now or datetime.now(UTC)
    sent = 0
    for uid in await subscribed_users(db):
        p = await prefs_of(db, uid)
        acc = await db.get(GoogleAccount, uid)
        if not p["calendar"] or acc is None or not google.has_calendar(acc.scopes):
            continue
        lead = timedelta(minutes=int(p["calendar_minutes"]))
        try:
            async with cal_router._http() as http:
                cal = google.Calendar(google.decrypt(acc.refresh_token_enc), http)
                cals = await cal.calendars()
                shown = [c for c in cals if c["id"] in cal_router._shown(acc, cals)]
                lists = await asyncio.gather(
                    *(cal.events(c["id"], now.isoformat(), (now + lead).isoformat()) for c in shown)
                )
        except google.GoogleError as err:
            log.warning("calendar reminders for user %s: %s", uid, err)
            continue
        tz = await user_tz(db, uid)
        for c, events in zip(shown, lists, strict=True):
            for e in events:
                start = e.get("start", {}).get("dateTime")
                if e.get("status") == "cancelled" or not start:
                    continue  # all-day events don't get a "starts soon" push
                at = datetime.fromisoformat(start)
                if not (now <= at <= now + lead):
                    continue
                if not await once(db, f"cal:{uid}:{c['id']}:{e['id']}:{start}"):
                    continue
                mins = max(1, round((at - now).total_seconds() / 60))
                where = e.get("hangoutLink") or e.get("location") or ""
                body = f"{at.astimezone(tz):%-I:%M %p} · in {mins} min" + (
                    f" · {where[:60]}" if where else ""
                )
                sent += await send(
                    db, uid, e.get("summary") or "Event", body, url="/calendar", tag=e["id"]
                )
    return sent


async def daily_reminders(db: AsyncSession, now: datetime | None = None) -> int:
    """Hourly tick: 8:00 local morning summary, 20:00 local habits reminder."""
    from app.modules.applications.models import Application
    from app.modules.dashboard import services as dash
    from app.modules.dashboard.models import Board, BoardColumn, Habit, HabitCheck, Task
    from app.modules.jobs.models import Digest

    now = now or datetime.now(UTC)
    sent = 0
    for uid in await subscribed_users(db):
        p = await prefs_of(db, uid)
        local = now.astimezone(await user_tz(db, uid))
        today: date = local.date()

        if local.hour == 8 and p["morning"] and await once(db, f"morning:{uid}:{today}"):
            digest = await db.scalar(
                select(Digest).where(Digest.user_id == uid, Digest.day == today)
            )
            jobs = len(digest.job_ids) if digest else 0
            followups = len(
                list(
                    await db.scalars(
                        select(Application.id).where(
                            Application.user_id == uid,
                            Application.next_action_at <= today,
                            Application.status.notin_(["rejected", "ghosted", "offer"]),
                        )
                    )
                )
            )
            tasks = len(
                list(
                    await db.scalars(
                        select(Task.id)
                        .join(BoardColumn)
                        .join(Board)
                        .where(
                            Board.user_id == uid,
                            BoardColumn.is_done.is_(False),
                            Task.due_date <= today,
                        )
                    )
                )
            )
            parts = [
                f"{jobs} new jobs" if jobs else None,
                f"{followups} follow-ups" if followups else None,
                f"{tasks} tasks due" if tasks else None,
            ]
            text = ", ".join(x for x in parts if x)
            if text:
                sent += await send(db, uid, "Good morning", text, url="/", tag="morning")

        if local.hour == 20 and p["habits"] and await once(db, f"habits:{uid}:{today}"):
            habits = list(
                await db.scalars(
                    select(Habit).where(Habit.user_id == uid, Habit.archived.is_(False))
                )
            )
            done = set(
                await db.scalars(select(HabitCheck.habit_id).where(HabitCheck.date == today))
            )
            left = [
                h.name for h in habits if dash.is_due(today, h.days_of_week) and h.id not in done
            ]
            if left:
                sent += await send(
                    db,
                    uid,
                    f"{len(left)} habit{'s' if len(left) > 1 else ''} left today",
                    ", ".join(left[:4]) + ("…" if len(left) > 4 else ""),
                    url="/habits",
                    tag="habits",
                )
    return sent


async def fire_timer(db: AsyncSession, user_id: int, token: str, title: str, body: str) -> int:
    row = await db.get(PushPrefs, user_id)
    if row is None or row.timer_token != token:
        return 0  # paused, reset or rescheduled since
    row.timer_token = row.timer_at = row.timer_job_id = None
    await db.commit()
    if not (await prefs_of(db, user_id))["timer"]:
        return 0
    return await send(db, user_id, title, body, url="/productivity", tag="timer", ttl=300)


async def forget_old_sent(db: AsyncSession, days: int = 30) -> None:
    cutoff = datetime.now(UTC) - timedelta(days=days)
    await db.execute(delete(PushSent).where(PushSent.sent_at < cutoff))
    await db.commit()
