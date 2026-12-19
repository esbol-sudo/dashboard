"""Islam: daily dhikr, Quran reading and saved ayahs, the Ramadan diary, hadiths."""

from datetime import date, timedelta
from typing import Annotated, Literal, Self

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import AfterValidator, BaseModel, BeforeValidator, Field, model_validator
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.islam.data import AYAHS, RAMADAN
from app.modules.islam.models import (
    Dhikr,
    DhikrCount,
    Hadith,
    QuranReading,
    RamadanDay,
    RamadanPeriod,
    SavedAyah,
)

router = APIRouter(prefix="/islam", tags=["islam"])


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


Title = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=200)]
LongText = Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=20_000)]
Note = Annotated[str | None, Field(max_length=20_000), AfterValidator(_blank_to_none)]
Surah = Annotated[int, Field(ge=1, le=len(AYAHS))]
AyahStatus = Literal["saved", "learning", "memorized"]


def ayah_index(surah: int, ayah: int) -> int:
    """Position in the whole Quran, 1..6236."""
    return sum(AYAHS[: surah - 1]) + ayah


def _check_ayah(surah: int, ayah: int) -> None:
    if not 1 <= ayah <= AYAHS[surah - 1]:
        raise ValueError(f"Surah {surah} has {AYAHS[surah - 1]} ayahs")


async def _owned[T: (Dhikr, QuranReading, SavedAyah, Hadith)](
    db: AsyncSession, model: type[T], item_id: int, user: User
) -> T:
    item = await db.get(model, item_id)
    if item is None or item.user_id != user.id:
        raise HTTPException(404, "Not found")
    return item


async def _save[T: (Dhikr, QuranReading, SavedAyah, Hadith)](
    db: AsyncSession, item: T, body: BaseModel
) -> T:
    for k, v in body.model_dump().items():
        setattr(item, k, v)
    db.add(item)
    await db.commit()
    return item


async def _delete[T: (Dhikr, QuranReading, SavedAyah, Hadith)](
    db: AsyncSession, model: type[T], item_id: int, user: User
) -> Response:
    await db.delete(await _owned(db, model, item_id, user))
    await db.commit()
    return Response(status_code=204)


# ---------------------------------------------------------------- dhikr


class DhikrIn(BaseModel):
    title: Title
    arabic: Note = None
    target: int = Field(default=33, ge=1, le=100_000)


class DhikrOut(BaseModel):
    id: int
    title: str
    arabic: str | None
    target: int
    today: int
    week: int  # last 7 days
    total: int


class CountIn(BaseModel):
    day: date
    delta: int = Field(ge=-100_000, le=100_000)


class CountOut(BaseModel):
    count: int


class DhikrDayOut(BaseModel):
    dhikr_id: int
    day: date
    count: int
    target: int  # the goal on that day


@router.get("/dhikrs", response_model=list[DhikrOut])
async def list_dhikrs(
    today: date, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[DhikrOut]:
    c = DhikrCount.count
    rows = await db.execute(
        select(
            Dhikr,
            func.coalesce(func.sum(c).filter(DhikrCount.day == today), 0),
            func.coalesce(
                func.sum(c).filter(
                    DhikrCount.day > today - timedelta(days=7), DhikrCount.day <= today
                ),
                0,
            ),
            func.coalesce(func.sum(c), 0),
        )
        .outerjoin(DhikrCount)
        .where(Dhikr.user_id == user.id)
        .group_by(Dhikr.id)
        .order_by(Dhikr.id)
    )
    return [
        DhikrOut(
            id=d.id,
            title=d.title,
            arabic=d.arabic,
            target=d.target,
            today=day,
            week=week,
            total=total,
        )
        for d, day, week, total in rows
    ]


@router.get("/dhikrs/history", response_model=list[DhikrDayOut])
async def dhikr_history(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[DhikrCount]:
    """Every day something was said, oldest first."""
    return list(
        await db.scalars(
            select(DhikrCount)
            .join(Dhikr)
            .where(Dhikr.user_id == user.id, DhikrCount.count > 0)
            .order_by(DhikrCount.day, DhikrCount.dhikr_id)
        )
    )


@router.post("/dhikrs", status_code=204)
async def create_dhikr(
    body: DhikrIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await _save(db, Dhikr(user_id=user.id), body)
    return Response(status_code=204)


@router.put("/dhikrs/{item_id}", status_code=204)
async def update_dhikr(
    item_id: int,
    body: DhikrIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    await _save(db, await _owned(db, Dhikr, item_id, user), body)
    return Response(status_code=204)


@router.delete("/dhikrs/{item_id}", status_code=204)
async def delete_dhikr(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    return await _delete(db, Dhikr, item_id, user)


@router.post("/dhikrs/{item_id}/count", response_model=CountOut)
async def count_dhikr(
    item_id: int,
    body: CountIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> CountOut:
    """Add to the day's count in one statement, so quick taps never overwrite each other."""
    dhikr = await _owned(db, Dhikr, item_id, user)
    n = await db.scalar(
        insert(DhikrCount)
        .values(dhikr_id=item_id, day=body.day, count=max(0, body.delta), target=dhikr.target)
        .on_conflict_do_update(
            index_elements=["dhikr_id", "day"],
            set_={
                "count": func.greatest(0, DhikrCount.count + body.delta),
                "target": dhikr.target,
            },
        )
        .returning(DhikrCount.count)
    )
    await db.commit()
    return CountOut(count=n or 0)


# ---------------------------------------------------------------- quran


class ReadingIn(BaseModel):
    day: date
    from_surah: Surah
    from_ayah: int
    to_surah: Surah
    to_ayah: int
    note: Note = None

    @model_validator(mode="after")
    def _passage(self) -> Self:
        _check_ayah(self.from_surah, self.from_ayah)
        _check_ayah(self.to_surah, self.to_ayah)
        if (self.to_surah, self.to_ayah) < (self.from_surah, self.from_ayah):
            raise ValueError("The passage ends before it starts")
        return self


class ReadingOut(BaseModel):
    id: int
    day: date
    from_surah: int
    from_ayah: int
    to_surah: int
    to_ayah: int
    note: str | None
    ayahs: int


class SavedAyahIn(BaseModel):
    surah: Surah
    ayah: int
    status: AyahStatus = "saved"
    note: Note = None

    @model_validator(mode="after")
    def _exists(self) -> Self:
        _check_ayah(self.surah, self.ayah)
        return self


class SavedAyahOut(BaseModel):
    id: int
    surah: int
    ayah: int
    status: AyahStatus
    note: str | None


def _reading_out(r: QuranReading) -> ReadingOut:
    fields = {k: getattr(r, k) for k in ReadingOut.model_fields if k != "ayahs"}
    n = ayah_index(r.to_surah, r.to_ayah) - ayah_index(r.from_surah, r.from_ayah) + 1
    return ReadingOut(**fields, ayahs=n)


@router.get("/quran/readings", response_model=list[ReadingOut])
async def list_readings(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[ReadingOut]:
    """Latest first: the first one's end is the current place."""
    rows = await db.scalars(
        select(QuranReading)
        .where(QuranReading.user_id == user.id)
        .order_by(QuranReading.day.desc(), QuranReading.id.desc())
    )
    return [_reading_out(r) for r in rows]


@router.post("/quran/readings", response_model=ReadingOut, status_code=201)
async def create_reading(
    body: ReadingIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ReadingOut:
    return _reading_out(await _save(db, QuranReading(user_id=user.id), body))


@router.put("/quran/readings/{item_id}", response_model=ReadingOut)
async def update_reading(
    item_id: int,
    body: ReadingIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ReadingOut:
    return _reading_out(await _save(db, await _owned(db, QuranReading, item_id, user), body))


@router.delete("/quran/readings/{item_id}", status_code=204)
async def delete_reading(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    return await _delete(db, QuranReading, item_id, user)


@router.get("/quran/ayahs", response_model=list[SavedAyahOut])
async def list_ayahs(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[SavedAyah]:
    return list(
        await db.scalars(
            select(SavedAyah)
            .where(SavedAyah.user_id == user.id)
            .order_by(SavedAyah.surah, SavedAyah.ayah, SavedAyah.id)
        )
    )


@router.post("/quran/ayahs", response_model=SavedAyahOut, status_code=201)
async def create_ayah(
    body: SavedAyahIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> SavedAyah:
    return await _save(db, SavedAyah(user_id=user.id), body)


@router.put("/quran/ayahs/{item_id}", response_model=SavedAyahOut)
async def update_ayah(
    item_id: int,
    body: SavedAyahIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SavedAyah:
    return await _save(db, await _owned(db, SavedAyah, item_id, user), body)


@router.delete("/quran/ayahs/{item_id}", status_code=204)
async def delete_ayah(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    return await _delete(db, SavedAyah, item_id, user)


# ---------------------------------------------------------------- ramadan


class PeriodIn(BaseModel):
    start: date
    days: Literal[29, 30]


class PeriodOut(BaseModel):
    year: int  # Hijri
    start: date
    days: int
    adjusted: bool  # set by hand, not the calendar's estimate


class RamadanDayIn(BaseModel):
    fasted: bool | None = None
    taraweeh: bool = False
    text: Note = None


class RamadanDayOut(RamadanDayIn):
    day: date


class RamadanOut(BaseModel):
    periods: list[PeriodOut]  # oldest first
    diary: list[RamadanDayOut]


@router.get("/ramadan", response_model=RamadanOut)
async def get_ramadan(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> RamadanOut:
    mine = {
        p.year: p
        for p in await db.scalars(select(RamadanPeriod).where(RamadanPeriod.user_id == user.id))
    }
    periods = []
    for year, (start, days) in RAMADAN.items():
        p = mine.get(year)
        periods.append(
            PeriodOut(
                year=year,
                start=p.start if p else start,
                days=p.days if p else days,
                adjusted=p is not None,
            )
        )
    diary = await db.scalars(
        select(RamadanDay).where(RamadanDay.user_id == user.id).order_by(RamadanDay.day)
    )
    return RamadanOut(
        periods=periods,
        diary=[RamadanDayOut.model_validate(d, from_attributes=True) for d in diary],
    )


@router.put("/ramadan/periods/{year}", status_code=204)
async def set_period(
    year: int,
    body: PeriodIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    if year not in RAMADAN:
        raise HTTPException(404, "Unknown year")
    if abs((body.start - RAMADAN[year][0]).days) > 3:
        raise HTTPException(422, "The start can move by 3 days at most")
    values = body.model_dump()
    await db.execute(
        insert(RamadanPeriod)
        .values(user_id=user.id, year=year, **values)
        .on_conflict_do_update(index_elements=["user_id", "year"], set_=values)
    )
    await db.commit()
    return Response(status_code=204)


@router.put("/ramadan/days/{day}", status_code=204)
async def set_ramadan_day(
    day: date,
    body: RamadanDayIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    values = body.model_dump()
    await db.execute(
        insert(RamadanDay)
        .values(user_id=user.id, day=day, **values)
        .on_conflict_do_update(index_elements=["user_id", "day"], set_=values)
    )
    await db.commit()
    return Response(status_code=204)


# ---------------------------------------------------------------- hadiths


class HadithIn(BaseModel):
    text: LongText
    source: Annotated[str | None, Field(max_length=200), AfterValidator(_blank_to_none)] = None
    topic: Annotated[str | None, Field(max_length=60), AfterValidator(_blank_to_none)] = None
    note: Note = None
    learned: bool = False


class HadithOut(HadithIn):
    id: int


@router.get("/hadiths", response_model=list[HadithOut])
async def list_hadiths(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[Hadith]:
    return list(
        await db.scalars(select(Hadith).where(Hadith.user_id == user.id).order_by(Hadith.id.desc()))
    )


@router.post("/hadiths", response_model=HadithOut, status_code=201)
async def create_hadith(
    body: HadithIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Hadith:
    return await _save(db, Hadith(user_id=user.id), body)


@router.put("/hadiths/{item_id}", response_model=HadithOut)
async def update_hadith(
    item_id: int,
    body: HadithIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Hadith:
    return await _save(db, await _owned(db, Hadith, item_id, user), body)


@router.delete("/hadiths/{item_id}", status_code=204)
async def delete_hadith(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    return await _delete(db, Hadith, item_id, user)
