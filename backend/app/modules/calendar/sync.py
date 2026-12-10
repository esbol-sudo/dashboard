"""Two-way sync between LifeOS's calendar (calendar_events) and Google Calendar.

LifeOS works on its own: events are stored here and the UI reads only the DB. When Google
is connected, a sync pass:
  1. pushes local changes: creates/patches events flagged `dirty`, deletes tombstones;
  2. pulls every shown Google calendar for a window (60 days back, ~13 months ahead),
     upserts what it finds and drops synced rows Google no longer has.
A pending local change always wins over the pulled copy (it was just pushed).

Runs from the worker every 5 minutes, right after each edit (deferred task), and on
demand from the Calendar page. A per-user advisory lock keeps passes from overlapping.
"""

import asyncio
import logging
from datetime import UTC, date, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.calendar.models import CalendarEvent
from app.modules.google import client as google
from app.modules.google.models import GoogleAccount

log = logging.getLogger("app.calendar.sync")

WINDOW_PAST = timedelta(days=60)
WINDOW_AHEAD = timedelta(days=400)
MAX_PER_CALENDAR = 5000
LOCK_BASE = 73_000_000  # pg advisory lock key = LOCK_BASE + user_id
DEFAULT_GOOGLE_COLOR = "#4285f4"
SKIPPED_TYPES = {"workingLocation"}  # Google's "working from" markers aren't events


def _http() -> httpx.AsyncClient:  # replaced in tests
    return httpx.AsyncClient(timeout=20)


def calendar_info(c: dict) -> dict[str, Any]:
    return {
        "id": c["id"],
        "name": c.get("summaryOverride") or c.get("summary") or c["id"],
        "color": c.get("backgroundColor") or DEFAULT_GOOGLE_COLOR,
        "primary": bool(c.get("primary")),
        "writable": c.get("accessRole") in ("owner", "writer"),
        "selected": bool(c.get("selected")),
    }


def shown_ids(acc: GoogleAccount, cals: list[dict[str, Any]]) -> set[str]:
    """Calendars to show: the user's pick, or Google's own "selected" ones by default."""
    if acc.calendar_ids is not None:
        return set(acc.calendar_ids)
    return {c["id"] for c in cals if c.get("selected") or c.get("primary")}


def google_body(ev: CalendarEvent) -> dict[str, Any]:
    """Event payload for Google. Nulls clear the other start/end form on a PATCH."""
    body: dict[str, Any] = {
        "summary": ev.title,
        "description": ev.description or "",
        "location": ev.location or "",
    }
    if ev.all_day:
        assert ev.start_date and ev.end_date
        body["start"] = {"date": ev.start_date.isoformat(), "dateTime": None}
        body["end"] = {"date": ev.end_date.isoformat(), "dateTime": None}
    else:
        assert ev.start_at and ev.end_at
        body["start"] = {"dateTime": ev.start_at.isoformat(), "date": None}
        body["end"] = {"dateTime": ev.end_at.isoformat(), "date": None}
    return body


def _create_body(ev: CalendarEvent) -> dict[str, Any]:
    body = google_body(ev)
    for k in ("start", "end"):
        body[k] = {kk: v for kk, v in body[k].items() if v is not None}
    return body


def _meet(g: dict) -> str | None:
    return next(
        (
            p.get("uri")
            for p in (g.get("conferenceData") or {}).get("entryPoints", [])
            if p.get("entryPointType") == "video"
        ),
        g.get("hangoutLink"),
    )


def apply_google(ev: CalendarEvent, g: dict, writable: bool) -> None:
    """Copy a Google event onto a local row."""
    s, e = g.get("start") or {}, g.get("end") or {}
    ev.title = (g.get("summary") or "(no title)")[:300]
    ev.description = g.get("description")
    ev.location = (g.get("location") or None) and g["location"][:1000]
    if "date" in s:
        ev.all_day = True
        ev.start_date = date.fromisoformat(s["date"])
        ev.end_date = date.fromisoformat(e["date"]) if e.get("date") else ev.start_date
        if ev.end_date <= ev.start_date:
            ev.end_date = ev.start_date + timedelta(days=1)
        ev.start_at = ev.end_at = None
    else:
        ev.all_day = False
        ev.start_at = datetime.fromisoformat(s["dateTime"])
        ev.end_at = datetime.fromisoformat(e["dateTime"]) if e.get("dateTime") else ev.start_at
        ev.start_date = ev.end_date = None
    ev.html_link = g.get("htmlLink")
    ev.meet_url = _meet(g)
    ev.editable = writable and not g.get("locked") and g.get("eventType") != "birthday"
    ev.color = None


def overlaps(ev: CalendarEvent, start: datetime, end: datetime) -> bool:
    if ev.all_day:
        assert ev.start_date and ev.end_date
        return ev.start_date < end.date() and ev.end_date > start.date()
    assert ev.start_at and ev.end_at
    return ev.start_at < end and ev.end_at > start


async def _push(cal: google.Calendar, ev: CalendarEvent, cals: dict[str, dict]) -> None:
    target = cals.get(ev.google_calendar_id or "")
    if target is None or not target["writable"]:
        # the calendar was removed or became read-only: keep the event in LifeOS only
        ev.google_calendar_id = ev.google_event_id = ev.html_link = None
        ev.dirty = False
        return
    g: dict | None = None
    if ev.google_event_id:
        try:
            g = await cal.patch_event(target["id"], ev.google_event_id, google_body(ev))
        except google.GoogleError as e:
            if e.status not in (404, 410):
                raise
            ev.google_event_id = None  # deleted in Google meanwhile: create it again
    if g is None:
        g = await cal.create_event(target["id"], _create_body(ev))
        ev.google_event_id = g["id"]
    ev.html_link = g.get("htmlLink")
    ev.meet_url = _meet(g) or ev.meet_url
    ev.dirty = False


async def sync_user(db: AsyncSession, user_id: int, now: datetime | None = None) -> bool:
    """One sync pass for a user. Returns False if Google isn't connected or a pass is running."""
    acc = await db.get(GoogleAccount, user_id)
    if acc is None or not google.has_calendar(acc.scopes):
        return False
    got_lock = (
        await db.execute(select(func.pg_try_advisory_xact_lock(LOCK_BASE + user_id)))
    ).scalar()
    if not got_lock:
        return False

    now = now or datetime.now(UTC)
    rows = list(
        (
            await db.execute(
                select(CalendarEvent)
                .where(
                    CalendarEvent.user_id == user_id,
                    CalendarEvent.google_calendar_id.is_not(None),
                )
                .with_for_update()
            )
        ).scalars()
    )
    gone: set[int] = set()
    try:
        async with _http() as http:
            cal = google.Calendar(google.decrypt(acc.refresh_token_enc), http)
            items = await cal.calendars()
            cals = {c["id"]: calendar_info(c) for c in items}
            acc.calendars_cache = list(cals.values())

            # 1. push
            for ev in rows:
                if ev.deleted:
                    gcal = ev.google_calendar_id
                    if ev.google_event_id and gcal and gcal in cals:
                        await cal.delete_event(gcal, ev.google_event_id)
                    await db.delete(ev)
                    gone.add(ev.id)
                elif ev.dirty:
                    await _push(cal, ev, cals)
            await db.flush()

            # 2. pull
            shown = shown_ids(acc, list(cals.values()))
            tmin, tmax = now - WINDOW_PAST, now + WINDOW_AHEAD
            chosen = [c for c in cals.values() if c["id"] in shown]
            results = await asyncio.gather(
                *(
                    cal.events(c["id"], tmin.isoformat(), tmax.isoformat(), MAX_PER_CALENDAR)
                    for c in chosen
                )
            )
            alive = [ev for ev in rows if ev.id not in gone]
            by_key = {(ev.google_calendar_id, ev.google_event_id): ev for ev in alive}
            seen: set[tuple[str, str]] = set()
            complete: set[str] = set()
            for c, events in zip(chosen, results, strict=True):
                if len(events) < MAX_PER_CALENDAR:
                    complete.add(c["id"])
                for g in events:
                    if g.get("status") == "cancelled" or g.get("eventType") in SKIPPED_TYPES:
                        continue
                    if not (g.get("start") or {}).keys() & {"date", "dateTime"}:
                        continue
                    key = (c["id"], g["id"])
                    seen.add(key)
                    found = by_key.get(key)
                    if found is None:
                        ev = CalendarEvent(
                            user_id=user_id,
                            google_calendar_id=c["id"],
                            google_event_id=g["id"],
                            dirty=False,
                            deleted=False,
                        )
                        db.add(ev)
                        by_key[key] = ev
                    elif found.dirty or found.deleted:
                        continue
                    else:
                        ev = found
                    apply_google(ev, g, c["writable"])

            # 3. drop synced rows Google no longer has, and rows of hidden calendars
            for ev in alive:
                if ev.dirty or ev.deleted or not ev.google_event_id:
                    continue
                cid = ev.google_calendar_id or ""
                key = (cid, ev.google_event_id)
                if cid not in shown or (
                    cid in complete and key not in seen and overlaps(ev, tmin, tmax)
                ):
                    await db.delete(ev)
        acc.last_synced_at = now
        acc.sync_error = None
    except google.GoogleError as e:
        log.warning("calendar sync for user %s: %s", user_id, e)
        acc.sync_error = str(e)[:1000]
    except httpx.HTTPError as e:
        log.warning("calendar sync for user %s: %r", user_id, e)
        acc.sync_error = "Google Calendar is unreachable, will retry"
    await db.commit()
    return True


async def sync_all(db: AsyncSession) -> int:
    """Sync every user with Google Calendar connected (periodic task)."""
    ids = list((await db.execute(select(GoogleAccount.user_id, GoogleAccount.scopes))).all())
    n = 0
    for uid, scopes in ids:
        if google.has_calendar(scopes):
            try:
                n += await sync_user(db, uid)
            except Exception:
                log.exception("calendar sync for user %s failed", uid)
                await db.rollback()
    return n
