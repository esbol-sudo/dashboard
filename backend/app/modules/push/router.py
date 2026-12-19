"""Web Push API: subscribe devices, preferences, test push, focus-timer alarm."""

import secrets
from datetime import UTC, datetime, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.push import service
from app.modules.push.models import PushPrefs, PushSubscription

router = APIRouter(prefix="/push", tags=["push"])


class Prefs(BaseModel):
    timer: bool = True
    calendar: bool = True
    calendar_minutes: int = Field(default=10, ge=1, le=120)
    morning: bool = True
    habits: bool = True
    lang: Literal["en", "ru"] = "en"


class PushConfig(BaseModel):
    public_key: str
    devices: int
    prefs: Prefs


class Keys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class SubscriptionIn(BaseModel):
    endpoint: str = Field(min_length=10, max_length=2000)
    keys: Keys
    user_agent: str | None = Field(default=None, max_length=300)


class EndpointIn(BaseModel):
    endpoint: str


class TimerIn(BaseModel):
    at: AwareDatetime
    title: str = Field(max_length=100)
    body: str = Field(max_length=200)


class TestOut(BaseModel):
    delivered: int


@router.get("/config", response_model=PushConfig)
async def config(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> PushConfig:
    v = await service.vapid(db)
    devices = await db.scalar(
        select(func.count())
        .select_from(PushSubscription)
        .where(PushSubscription.user_id == user.id)
    )
    return PushConfig(
        public_key=v.public_key,
        devices=devices or 0,
        prefs=Prefs(**await service.prefs_of(db, user.id)),
    )


@router.post("/subscribe", status_code=204)
async def subscribe(
    body: SubscriptionIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    values: dict[str, Any] = {
        "user_id": user.id,
        "endpoint": body.endpoint,
        "p256dh": body.keys.p256dh,
        "auth": body.keys.auth,
        "user_agent": body.user_agent,
    }
    stmt = insert(PushSubscription).values(**values)
    await db.execute(stmt.on_conflict_do_update(index_elements=["endpoint"], set_=values))
    await db.commit()
    return Response(status_code=204)


@router.post("/unsubscribe", status_code=204)
async def unsubscribe(
    body: EndpointIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.execute(
        delete(PushSubscription).where(
            PushSubscription.user_id == user.id, PushSubscription.endpoint == body.endpoint
        )
    )
    await db.commit()
    return Response(status_code=204)


async def _prefs_row(db: AsyncSession, user: User) -> PushPrefs:
    row = await db.get(PushPrefs, user.id)
    if row is None:
        row = PushPrefs(user_id=user.id, prefs={})
        db.add(row)
    return row


@router.put("/prefs", response_model=Prefs)
async def set_prefs(
    body: Prefs, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Prefs:
    row = await _prefs_row(db, user)
    row.prefs = body.model_dump()
    await db.commit()
    return body


@router.post("/test", response_model=TestOut)
async def test(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> TestOut:
    ru = (await service.prefs_of(db, user.id))["lang"] == "ru"
    text = (
        "Уведомления на этом устройстве работают." if ru else "Notifications work on this device."
    )
    n = await service.send(db, user.id, "LifeOS", text, tag="test")
    if n == 0:
        raise HTTPException(409, "No device accepted the push: enable notifications again")
    return TestOut(delivered=n)


@router.put("/timer", status_code=204)
async def set_timer(
    body: TimerIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    """Schedule the "block finished" push; replaces any pending one."""
    from app.tasks import push_timer

    now = datetime.now(UTC)
    if not now < body.at < now + timedelta(hours=3):
        raise HTTPException(422, "the alarm must be within the next 3 hours")
    row = await _prefs_row(db, user)
    row.timer_token = secrets.token_hex(16)
    row.timer_at = body.at
    await db.commit()
    row.timer_job_id = await push_timer.configure(schedule_at=body.at).defer_async(
        user_id=user.id, token=row.timer_token, title=body.title, body=body.body
    )
    await db.commit()
    return Response(status_code=204)


@router.delete("/timer", status_code=204)
async def cancel_timer(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    row = await db.get(PushPrefs, user.id)
    if row is not None:
        # the scheduled job stays queued but finds no matching token and does nothing
        row.timer_token = row.timer_at = row.timer_job_id = None
        await db.commit()
    return Response(status_code=204)
