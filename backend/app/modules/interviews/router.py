"""Interviews: companies I'm interviewing with, stage by stage, with notes and AI prep."""

from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.interviews.models import (
    STAGES,
    CandidateProfile,
    InterviewProcess,
    InterviewRound,
)

router = APIRouter(prefix="/interviews", tags=["interviews"])

Stage = Literal["screening", "hiring_manager", "technical", "behavioral", "final", "offer"]
Outcome = Literal["active", "accepted", "rejected", "withdrawn"]
Result = Literal["pending", "passed", "failed", "cancelled"]
AIStatus = Literal["idle", "running", "done", "error"]

S200 = Field(default=None, max_length=200)
TEXT = Field(default=None, max_length=50_000)


class Source(BaseModel):
    url: str
    title: str


class RoundIn(BaseModel):
    stage: Stage
    title: str = Field(min_length=1, max_length=200)
    scheduled_at: datetime | None = None
    duration_min: int | None = Field(default=None, ge=5, le=600)
    interviewers: str | None = Field(default=None, max_length=2000)
    format: str | None = Field(default=None, max_length=300)
    notes: str | None = TEXT
    result: Result = "pending"


class RoundPatch(BaseModel):
    stage: Stage | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    scheduled_at: datetime | None = None
    duration_min: int | None = Field(default=None, ge=5, le=600)
    interviewers: str | None = Field(default=None, max_length=2000)
    format: str | None = Field(default=None, max_length=300)
    notes: str | None = TEXT
    result: Result | None = None


class RoundOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    process_id: int
    stage: Stage
    title: str
    scheduled_at: datetime | None
    duration_min: int | None
    interviewers: str | None
    format: str | None
    notes: str | None
    result: Result
    prep: str | None
    prep_sources: list[Source] | None
    prep_status: AIStatus
    prep_error: str | None
    prep_at: datetime | None


class ProcessIn(BaseModel):
    company: str = Field(min_length=1, max_length=200)
    role: str = Field(min_length=1, max_length=200)
    stage: Stage = "screening"
    outcome: Outcome = "active"
    job_url: str | None = Field(default=None, max_length=1000)
    location: str | None = S200
    compensation: str | None = S200
    source: str | None = S200
    contacts: str | None = Field(default=None, max_length=5000)
    next_step: str | None = Field(default=None, max_length=300)
    next_step_at: datetime | None = None
    job_description: str | None = TEXT
    notes: str | None = TEXT


class ProcessPatch(BaseModel):
    company: str | None = Field(default=None, min_length=1, max_length=200)
    role: str | None = Field(default=None, min_length=1, max_length=200)
    stage: Stage | None = None
    outcome: Outcome | None = None
    job_url: str | None = Field(default=None, max_length=1000)
    location: str | None = S200
    compensation: str | None = S200
    source: str | None = S200
    contacts: str | None = Field(default=None, max_length=5000)
    next_step: str | None = Field(default=None, max_length=300)
    next_step_at: datetime | None = None
    job_description: str | None = TEXT
    notes: str | None = TEXT
    brief: str | None = TEXT  # hand edits to the AI brief


class ProcessOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    company: str
    role: str
    stage: Stage
    outcome: Outcome
    job_url: str | None
    location: str | None
    compensation: str | None
    source: str | None
    contacts: str | None
    next_step: str | None
    next_step_at: datetime | None
    job_description: str | None
    notes: str | None
    brief: str | None
    brief_sources: list[Source] | None
    brief_status: AIStatus
    brief_error: str | None
    brief_at: datetime | None
    created_at: datetime
    updated_at: datetime
    rounds: list[RoundOut]


class ProfileIO(BaseModel):
    background: str = Field(default="", max_length=30_000)


# ------------------------------------------------------------------ helpers


async def _process(db: AsyncSession, pid: int, user: User) -> InterviewProcess:
    p = await db.get(InterviewProcess, pid)
    if p is None or p.user_id != user.id:
        raise HTTPException(404, "Interview not found")
    return p


async def _round(db: AsyncSession, rid: int, user: User) -> tuple[InterviewRound, InterviewProcess]:
    r = await db.get(InterviewRound, rid)
    if r is None:
        raise HTTPException(404, "Round not found")
    return r, await _process(db, r.process_id, user)


async def _rounds_of(db: AsyncSession, ids: list[int]) -> dict[int, list[InterviewRound]]:
    out: dict[int, list[InterviewRound]] = {i: [] for i in ids}
    if ids:
        rows = await db.scalars(
            select(InterviewRound)
            .where(InterviewRound.process_id.in_(ids))
            .order_by(InterviewRound.scheduled_at.nulls_last(), InterviewRound.id)
        )
        for r in rows:
            out[r.process_id].append(r)
    return out


def _out(p: InterviewProcess, rounds: list[InterviewRound]) -> dict[str, Any]:
    fields = {k: getattr(p, k) for k in ProcessOut.model_fields if k != "rounds"}
    return {**fields, "rounds": [RoundOut.model_validate(r) for r in rounds]}


async def _full(db: AsyncSession, p: InterviewProcess) -> dict[str, Any]:
    await db.refresh(p)
    return _out(p, (await _rounds_of(db, [p.id]))[p.id])


def _bump_stage(p: InterviewProcess, stage: str) -> None:
    """A round in a later stage moves the whole process forward."""
    if STAGES.index(stage) > STAGES.index(p.stage):
        p.stage = stage


async def _defer(kind: str, obj_id: int) -> None:
    from app.tasks import interviews_ai

    await interviews_ai.defer_async(kind=kind, obj_id=obj_id)


# ------------------------------------------------------------------ processes


@router.get("", response_model=list[ProcessOut])
async def list_processes(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[dict[str, Any]]:
    rows = list(
        await db.scalars(
            select(InterviewProcess)
            .where(InterviewProcess.user_id == user.id)
            .order_by(InterviewProcess.position, InterviewProcess.id.desc())
        )
    )
    rounds = await _rounds_of(db, [p.id for p in rows])
    return [_out(p, rounds[p.id]) for p in rows]


@router.post("", response_model=ProcessOut, status_code=201)
async def create_process(
    body: ProcessIn,
    research: bool = True,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    """Creates the process and, unless research=false, starts the AI company brief."""
    top = await db.scalar(
        select(func.coalesce(func.min(InterviewProcess.position), 1) - 1).where(
            InterviewProcess.user_id == user.id
        )
    )
    p = InterviewProcess(user_id=user.id, position=top, **body.model_dump())
    if research:
        p.brief_status = "running"
    db.add(p)
    await db.commit()
    if research:
        await _defer("brief", p.id)
    return await _full(db, p)


@router.get("/profile", response_model=ProfileIO)
async def get_profile(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ProfileIO:
    prof = await db.get(CandidateProfile, user.id)
    return ProfileIO(background=prof.background if prof else "")


@router.put("/profile", response_model=ProfileIO)
async def put_profile(
    body: ProfileIO, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ProfileIO:
    prof = await db.get(CandidateProfile, user.id)
    if prof is None:
        db.add(CandidateProfile(user_id=user.id, background=body.background))
    else:
        prof.background = body.background
    await db.commit()
    return body


@router.get("/{pid}", response_model=ProcessOut)
async def get_process(
    pid: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> dict[str, Any]:
    return await _full(db, await _process(db, pid, user))


@router.patch("/{pid}", response_model=ProcessOut)
async def update_process(
    pid: int,
    body: ProcessPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    p = await _process(db, pid, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        if k in ("company", "role", "stage", "outcome") and v is None:
            continue
        setattr(p, k, v)
    await db.commit()
    return await _full(db, p)


@router.delete("/{pid}", status_code=204)
async def delete_process(
    pid: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _process(db, pid, user))
    await db.commit()
    return Response(status_code=204)


@router.post("/{pid}/brief", response_model=ProcessOut, status_code=202)
async def generate_brief(
    pid: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> dict[str, Any]:
    """(Re)generate the AI company brief in the background; poll until brief_status != running."""
    p = await _process(db, pid, user)
    p.brief_status, p.brief_error = "running", None
    await db.commit()
    await _defer("brief", p.id)
    return await _full(db, p)


# ------------------------------------------------------------------ rounds


@router.post("/{pid}/rounds", response_model=ProcessOut, status_code=201)
async def add_round(
    pid: int,
    body: RoundIn,
    prep: bool = False,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    p = await _process(db, pid, user)
    r = InterviewRound(process_id=p.id, **body.model_dump())
    if prep:
        r.prep_status = "running"
    db.add(r)
    _bump_stage(p, body.stage)
    await db.commit()
    if prep:
        await _defer("prep", r.id)
    return await _full(db, p)


@router.patch("/rounds/{rid}", response_model=ProcessOut)
async def update_round(
    rid: int,
    body: RoundPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> dict[str, Any]:
    r, p = await _round(db, rid, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        if k in ("stage", "title", "result") and v is None:
            continue
        setattr(r, k, v)
    _bump_stage(p, r.stage)
    await db.commit()
    return await _full(db, p)


@router.delete("/rounds/{rid}", status_code=204)
async def delete_round(
    rid: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    r, _ = await _round(db, rid, user)
    await db.delete(r)
    await db.commit()
    return Response(status_code=204)


@router.post("/rounds/{rid}/prep", response_model=ProcessOut, status_code=202)
async def generate_prep(
    rid: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> dict[str, Any]:
    """(Re)generate AI prep for one round in the background."""
    r, p = await _round(db, rid, user)
    r.prep_status, r.prep_error = "running", None
    await db.commit()
    await _defer("prep", r.id)
    return await _full(db, p)
