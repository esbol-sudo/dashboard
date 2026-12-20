"""Exams to pass and the time spent studying for them, with a stopwatch."""

from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.education.models import StudyGoal, StudySession, StudyTimer

router = APIRouter(prefix="/education", tags=["education"])


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


class GoalIn(BaseModel):
    title: Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=200)]
    exam_on: date | None = None
    target_hours: float | None = Field(default=None, gt=0, le=10_000)
    color: str = Field(default="blue", max_length=20)
    notes: Annotated[str | None, Field(max_length=20_000), AfterValidator(_blank_to_none)] = None
    passed_on: date | None = None


class GoalOut(GoalIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    color: str


class SessionIn(BaseModel):
    goal_id: int
    day: date
    minutes: int = Field(ge=1, le=24 * 60)
    note: Annotated[str | None, Field(max_length=2000), AfterValidator(_blank_to_none)] = None


class SessionOut(SessionIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


class TimerIn(BaseModel):
    goal_id: int


class TimerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    goal_id: int
    started_at: datetime


class StudyOut(BaseModel):
    goals: list[GoalOut]  # the nearest exam first, undated last
    sessions: list[SessionOut]  # latest first
    timer: TimerOut | None


async def _goal(db: AsyncSession, goal_id: int, user: User) -> StudyGoal:
    g = await db.get(StudyGoal, goal_id)
    if g is None or g.user_id != user.id:
        raise HTTPException(404, "Not found")
    return g


async def _study_session(db: AsyncSession, item_id: int, user: User) -> StudySession:
    s = await db.get(StudySession, item_id)
    if s is None:
        raise HTTPException(404, "Not found")
    await _goal(db, s.goal_id, user)
    return s


@router.get("/study", response_model=StudyOut)
async def get_study(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> StudyOut:
    goals = await db.scalars(
        select(StudyGoal)
        .where(StudyGoal.user_id == user.id)
        .order_by(StudyGoal.exam_on.asc().nulls_last(), StudyGoal.id)
    )
    sessions = await db.scalars(
        select(StudySession)
        .join(StudyGoal)
        .where(StudyGoal.user_id == user.id)
        .order_by(StudySession.day.desc(), StudySession.id.desc())
    )
    timer = await db.get(StudyTimer, user.id)
    return StudyOut(
        goals=[GoalOut.model_validate(g) for g in goals],
        sessions=[SessionOut.model_validate(s) for s in sessions],
        timer=TimerOut.model_validate(timer) if timer else None,
    )


@router.post("/goals", response_model=GoalOut, status_code=201)
async def create_goal(
    body: GoalIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> StudyGoal:
    g = StudyGoal(user_id=user.id, **body.model_dump())
    db.add(g)
    await db.commit()
    return g


@router.put("/goals/{goal_id}", response_model=GoalOut)
async def update_goal(
    goal_id: int,
    body: GoalIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> StudyGoal:
    g = await _goal(db, goal_id, user)
    for k, v in body.model_dump().items():
        setattr(g, k, v)
    await db.commit()
    return g


@router.delete("/goals/{goal_id}", status_code=204)
async def delete_goal(
    goal_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    """Deletes the time logged for it too."""
    await db.delete(await _goal(db, goal_id, user))
    await db.commit()
    return Response(status_code=204)


@router.post("/sessions", response_model=SessionOut, status_code=201)
async def create_session(
    body: SessionIn,
    stop_timer: bool = False,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> StudySession:
    """With stop_timer the running stopwatch is cleared in the same step."""
    await _goal(db, body.goal_id, user)
    s = StudySession(**body.model_dump())
    db.add(s)
    if stop_timer and (timer := await db.get(StudyTimer, user.id)):
        await db.delete(timer)
    await db.commit()
    return s


@router.put("/sessions/{item_id}", response_model=SessionOut)
async def update_session(
    item_id: int,
    body: SessionIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> StudySession:
    s = await _study_session(db, item_id, user)
    await _goal(db, body.goal_id, user)
    for k, v in body.model_dump().items():
        setattr(s, k, v)
    await db.commit()
    return s


@router.delete("/sessions/{item_id}", status_code=204)
async def delete_session(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _study_session(db, item_id, user))
    await db.commit()
    return Response(status_code=204)


@router.put("/timer", response_model=TimerOut)
async def start_timer(
    body: TimerIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> StudyTimer:
    await _goal(db, body.goal_id, user)
    started = await db.scalar(
        insert(StudyTimer)
        .values(user_id=user.id, goal_id=body.goal_id, started_at=datetime.now(UTC))
        .on_conflict_do_nothing(index_elements=["user_id"])
        .returning(StudyTimer)
    )
    if started is None:
        raise HTTPException(409, "A timer is already running")
    await db.commit()
    return started


@router.delete("/timer", status_code=204)
async def discard_timer(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    if timer := await db.get(StudyTimer, user.id):
        await db.delete(timer)
        await db.commit()
    return Response(status_code=204)
