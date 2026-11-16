"""Google Calendar in LifeOS: pick calendars to show, list events, add and delete events.

Uses the same Google connection as Drive; the calendar scopes are added on demand
(/api/google/connect?feature=calendar).
"""

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import date, datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.resumes import google
from app.modules.resumes.models import GoogleAccount

router = APIRouter(prefix="/calendar", tags=["calendar"])


def _http() -> httpx.AsyncClient:  # replaced in tests
    return httpx.AsyncClient(timeout=20)


class CalendarOut(BaseModel):
    id: str
    name: str
    color: str
    primary: bool
    writable: bool
    shown: bool


class SelectionIn(BaseModel):
    ids: list[str] = Field(max_length=50)


class CalEventOut(BaseModel):
    id: str
    calendar_id: str
    title: str
    start: str  # RFC 3339 date-time, or YYYY-MM-DD for all-day events
    end: str
    all_day: bool
    location: str | None
    url: str | None  # open in Google Calendar
    meet_url: str | None
    color: str


class CalEventIn(BaseModel):
    calendar_id: str = "primary"
    title: str = Field(min_length=1, max_length=300)
    all_day: bool = False
    # timed: aware datetimes; all-day: dates (end exclusive is handled here)
    start: datetime | None = None
    end: datetime | None = None
    start_date: date | None = None
    end_date: date | None = None
    description: str | None = Field(default=None, max_length=8000)
    location: str | None = Field(default=None, max_length=300)

    @model_validator(mode="after")
    def _check(self) -> "CalEventIn":
        if self.all_day:
            if not self.start_date:
                raise ValueError("start_date is required for all-day events")
            if self.end_date and self.end_date < self.start_date:
                raise ValueError("end_date is before start_date")
        else:
            if not (self.start and self.end) or self.start.tzinfo is None:
                raise ValueError("start and end with a time zone are required")
            if self.end <= self.start:
                raise ValueError("end must be after start")
        return self


@asynccontextmanager
async def _calendar(
    db: AsyncSession, user: User
) -> AsyncIterator[tuple[google.Calendar, GoogleAccount]]:
    acc = await db.get(GoogleAccount, user.id)
    if acc is None or not google.has_calendar(acc.scopes):
        raise HTTPException(409, "Google Calendar is not connected")
    async with _http() as http:
        try:
            yield google.Calendar(google.decrypt(acc.refresh_token_enc), http), acc
        except google.GoogleError as e:
            raise HTTPException(502, str(e)) from e


def _shown(acc: GoogleAccount, cals: list[dict]) -> set[str]:
    if acc.calendar_ids is not None:
        return set(acc.calendar_ids)
    return {c["id"] for c in cals if c.get("selected") or c.get("primary")}


def _cal_out(c: dict, shown: set[str]) -> CalendarOut:
    return CalendarOut(
        id=c["id"],
        name=c.get("summaryOverride") or c.get("summary") or c["id"],
        color=c.get("backgroundColor") or "#4285f4",
        primary=bool(c.get("primary")),
        writable=c.get("accessRole") in ("owner", "writer"),
        shown=c["id"] in shown,
    )


def _event_out(e: dict, calendar_id: str, color: str) -> CalEventOut:
    s, en = e.get("start", {}), e.get("end", {})
    all_day = "date" in s
    meet = next(
        (
            p.get("uri")
            for p in (e.get("conferenceData") or {}).get("entryPoints", [])
            if p.get("entryPointType") == "video"
        ),
        e.get("hangoutLink"),
    )
    return CalEventOut(
        id=e["id"],
        calendar_id=calendar_id,
        title=e.get("summary") or "(no title)",
        start=s.get("date") or s.get("dateTime", ""),
        end=en.get("date") or en.get("dateTime", ""),
        all_day=all_day,
        location=e.get("location"),
        url=e.get("htmlLink"),
        meet_url=meet,
        color=color,
    )


@router.get("/calendars", response_model=list[CalendarOut])
async def calendars(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[CalendarOut]:
    async with _calendar(db, user) as (cal, acc):
        items = await cal.calendars()
    shown = _shown(acc, items)
    out = [_cal_out(c, shown) for c in items]
    return sorted(out, key=lambda c: (not c.primary, c.name.lower()))


@router.put("/selection", status_code=204)
async def select_calendars(
    body: SelectionIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    acc = await db.get(GoogleAccount, user.id)
    if acc is None or not google.has_calendar(acc.scopes):
        raise HTTPException(409, "Google Calendar is not connected")
    acc.calendar_ids = list(dict.fromkeys(body.ids))
    await db.commit()
    return Response(status_code=204)


@router.get("/events", response_model=list[CalEventOut])
async def events(
    start: datetime,
    end: datetime,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[CalEventOut]:
    if start.tzinfo is None or end.tzinfo is None:
        raise HTTPException(422, "start and end need a time zone offset")
    if (end - start).days > 62:
        raise HTTPException(422, "range is limited to 62 days")
    async with _calendar(db, user) as (cal, acc):
        items = await cal.calendars()
        shown = _shown(acc, items)
        chosen = [c for c in items if c["id"] in shown]
        # one request per calendar, in parallel
        results = await asyncio.gather(
            *(cal.events(c["id"], start.isoformat(), end.isoformat()) for c in chosen)
        )
        out = [
            _event_out(e, c["id"], c.get("backgroundColor") or "#4285f4")
            for c, evs in zip(chosen, results, strict=True)
            for e in evs
            if e.get("status") != "cancelled"
        ]
    return sorted(out, key=lambda e: (e.start[:10], not e.all_day, e.start))


@router.post("/events", response_model=CalEventOut, status_code=201)
async def create_event(
    body: CalEventIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> CalEventOut:
    payload: dict = {"summary": body.title}
    if body.description:
        payload["description"] = body.description
    if body.location:
        payload["location"] = body.location
    if body.all_day:
        assert body.start_date
        last = body.end_date or body.start_date
        # Google's all-day end date is exclusive
        payload["start"] = {"date": body.start_date.isoformat()}
        payload["end"] = {"date": date.fromordinal(last.toordinal() + 1).isoformat()}
    else:
        assert body.start and body.end
        payload["start"] = {"dateTime": body.start.isoformat()}
        payload["end"] = {"dateTime": body.end.isoformat()}
    async with _calendar(db, user) as (cal, _):
        items = await cal.calendars()
        target = next(
            (
                c
                for c in items
                if c["id"] == body.calendar_id
                or (body.calendar_id == "primary" and c.get("primary"))
            ),
            None,
        )
        if target is None:
            raise HTTPException(404, "Calendar not found")
        if target.get("accessRole") not in ("owner", "writer"):
            raise HTTPException(403, "This calendar is read-only")
        e = await cal.create_event(target["id"], payload)
    return _event_out(e, target["id"], target.get("backgroundColor") or "#4285f4")


@router.delete("/events", status_code=204)
async def delete_event(
    calendar_id: str,
    event_id: str,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    async with _calendar(db, user) as (cal, _):
        await cal.delete_event(calendar_id, event_id)
    return Response(status_code=204)
