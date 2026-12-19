"""Prayer times: the official timetable of the Muslim Board of Kazakhstan (DUMK, muftyat.kz).

It follows the Hanafi school (the later Asr). A year for a place is downloaded once and kept in
the database, so the times are there even when the service is not.
"""

import logging
from datetime import UTC, date, datetime, timedelta
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, TypeAdapter, ValidationError
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.islam.models import PrayerPlace, PrayerYear

log = logging.getLogger(__name__)
router = APIRouter(prefix="/islam/prayer", tags=["islam"])

API = "https://api.muftyat.kz"
REFRESH = timedelta(days=30)  # the board may correct the timetable

Coord = Annotated[str, Field(pattern=r"^-?\d{1,3}\.\d{1,8}$")]
Clock = Annotated[str, Field(pattern=r"^\d{2}:\d{2}$")]


def _http() -> httpx.AsyncClient:  # replaced in tests
    return httpx.AsyncClient(base_url=API, timeout=15, follow_redirects=True)


class Place(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    region: str | None = Field(max_length=200)
    lat: Coord
    lng: Coord


class PrayerDay(BaseModel):
    day: date = Field(validation_alias="Date")
    fajr: Clock
    sunrise: Clock
    dhuhr: Clock
    asr: Clock
    maghrib: Clock
    isha: Clock


class PrayerOut(BaseModel):
    place: Place
    today: PrayerDay
    tomorrow: PrayerDay


ASTANA = Place(title="Астана қаласы", region=None, lat="51.133333", lng="71.433333")
_days = TypeAdapter(list[PrayerDay])


async def _download(place: Place, year: int) -> list[dict]:
    async with _http() as http:
        r = await http.get(f"/prayer-times/{year}/{place.lat}/{place.lng}")
        r.raise_for_status()
        days = r.json()["result"]
    if len(_days.validate_python(days)) < 365:
        raise ValueError("The timetable is not complete")
    return days


async def _year(db: AsyncSession, place: Place, year: int) -> dict[date, PrayerDay]:
    key = {"lat": place.lat, "lng": place.lng, "year": year}
    row = await db.get(PrayerYear, key)
    days = row.days if row else None
    if row is None or datetime.now(UTC) - row.fetched_at > REFRESH:
        try:
            days = await _download(place, year)
        except (httpx.HTTPError, ValidationError, ValueError, KeyError, TypeError) as e:
            log.warning("muftyat.kz: %r", e)
            if days is None:
                raise HTTPException(502, "Prayer times are not available right now") from e
        else:
            values = {"days": days, "fetched_at": datetime.now(UTC)}
            await db.execute(
                insert(PrayerYear)
                .values(**key, **values)
                .on_conflict_do_update(index_elements=["lat", "lng", "year"], set_=values)
            )
            await db.commit()
    return {d.day: d for d in _days.validate_python(days)}


@router.get("", response_model=PrayerOut)
async def get_prayer_times(
    today: date, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> PrayerOut:
    if abs((today - date.today()).days) > 366:
        raise HTTPException(422, "Unknown year")
    mine = await db.get(PrayerPlace, user.id)
    place = Place.model_validate(mine, from_attributes=True) if mine else ASTANA
    tomorrow = today + timedelta(days=1)
    days = await _year(db, place, today.year)
    if tomorrow.year != today.year:
        days |= await _year(db, place, tomorrow.year)
    # 29 February may be missing: the neighbouring day differs by a minute or two
    first = days.get(today) or days[today - timedelta(days=1)]
    return PrayerOut(place=place, today=first, tomorrow=days.get(tomorrow) or first)


@router.put("/place", status_code=204)
async def set_place(
    body: Place, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    values = body.model_dump()
    await db.execute(
        insert(PrayerPlace)
        .values(user_id=user.id, **values)
        .on_conflict_do_update(index_elements=["user_id"], set_=values)
    )
    await db.commit()
    return Response(status_code=204)


@router.get("/cities", response_model=list[Place], dependencies=[Depends(current_user)])
async def search_cities(search: Annotated[str, Field(min_length=2, max_length=60)]) -> list[Place]:
    """Cities, towns and villages of Kazakhstan."""
    try:
        async with _http() as http:
            r = await http.get("/cities/", params={"search": search})
            r.raise_for_status()
            return [Place.model_validate(c) for c in r.json()["results"][:30]]
    except (httpx.HTTPError, ValidationError, ValueError, KeyError, TypeError) as e:
        log.warning("muftyat.kz: %r", e)
        raise HTTPException(502, "The list of cities is not available right now") from e
