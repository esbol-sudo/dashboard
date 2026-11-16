"""Job Radar API: daily digest, saved/hidden lists, search profile, manual refresh."""

from datetime import UTC, date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from procrastinate.exceptions import AlreadyEnqueued
from sqlalchemy import Select, and_, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.jobs import pipeline
from app.modules.jobs.models import Digest, FetchRun, Job, JobScore, JobState, SearchProfile
from app.modules.jobs.roles import role_key, seen_roles
from app.modules.jobs.schemas import (
    DigestOut,
    JobCard,
    JobDetail,
    JobList,
    ProfileOut,
    ProfilePatch,
    RefreshOut,
    RunOut,
    StateIn,
)

router = APIRouter(prefix="/jobs", tags=["jobs"])


def _card_query(profile: SearchProfile, user: User) -> Select:
    return (
        select(Job, JobScore, JobState.status)
        .outerjoin(JobScore, and_(JobScore.job_id == Job.id, JobScore.profile_id == profile.id))
        .outerjoin(JobState, and_(JobState.job_id == Job.id, JobState.user_id == user.id))
    )


def _card(
    job: Job,
    sc: JobScore | None,
    status: str | None,
    detail: bool = False,
    tracked: dict[str, str] | None = None,
) -> JobCard:
    data: dict[str, Any] = dict(
        id=job.id,
        source=job.source,
        company=job.company,
        title=job.title,
        url=job.url,
        location=job.location,
        workplace=job.workplace,
        salary_min=job.salary_min,
        salary_max=job.salary_max,
        salary_text=job.salary_text,
        posted_at=job.posted_at,
        first_seen_at=job.first_seen_at,
        score=sc.score if sc else None,
        passed=sc.passed if sc else None,
        reasons=sc.reasons if sc else [],
        flags=sc.flags if sc else [],
        reject_reason=sc.reject_reason if sc else None,
        status=status,
        tracked_status=(tracked or {}).get(role_key(job.company, job.title)),
    )
    return JobDetail(**data, description=job.description) if detail else JobCard(**data)


async def _profile(db: AsyncSession, user: User) -> SearchProfile:
    profile = await pipeline.get_or_create_profile(db, user)
    await db.commit()
    return profile


@router.get("/profile", response_model=ProfileOut)
async def get_profile(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> SearchProfile:
    return await _profile(db, user)


@router.patch("/profile", response_model=ProfileOut)
async def update_profile(
    body: ProfilePatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SearchProfile:
    profile = await _profile(db, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        if isinstance(v, list):
            v = [s.strip() for s in v if isinstance(s, str) and s.strip()] or (
                [] if k != "title_keywords" else profile.title_keywords
            )
        setattr(profile, k, v)
    # criteria changed: rescore what we already have (cheap, no network)
    await pipeline.score_jobs(db, profile, None, datetime.now(UTC))
    await db.commit()
    return profile


@router.get("/digest", response_model=DigestOut)
async def get_digest(
    day: date | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> DigestOut:
    profile = await _profile(db, user)
    day = day or pipeline.local_today(profile)
    digest = await db.scalar(select(Digest).where(Digest.user_id == user.id, Digest.day == day))
    if digest is None or not digest.job_ids:
        return DigestOut(day=day, items=[])
    rows = (await db.execute(_card_query(profile, user).where(Job.id.in_(digest.job_ids)))).all()
    tracked = (await seen_roles(db, user.id)).tracked
    by_id = {job.id: _card(job, sc, st, tracked=tracked) for job, sc, st in rows}
    return DigestOut(day=day, items=[by_id[i] for i in digest.job_ids if i in by_id])


@router.get("", response_model=JobList)
async def list_jobs(
    view: Literal["saved", "hidden", "applied", "matched", "rejected"] = "matched",
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> JobList:
    """matched = passed filters and still listed; rejected = for tuning the profile."""
    profile = await _profile(db, user)
    q = _card_query(profile, user)
    if view in ("saved", "hidden", "applied"):
        q = q.where(JobState.status == view).order_by(JobState.updated_at.desc())
    else:
        q = q.where(
            JobScore.passed.is_(view == "matched"),
            Job.last_seen_at >= datetime.now(UTC) - pipeline.STILL_OPEN,
        )
        if view == "matched":
            q = q.where(JobState.status.is_(None))
        q = q.order_by(JobScore.score.desc(), Job.posted_at.desc().nulls_last())
    seen = await seen_roles(db, user.id)
    if view != "matched":
        total = await db.scalar(select(func.count()).select_from(q.subquery())) or 0
        rows = (await db.execute(q.limit(limit).offset(offset))).all()
        return JobList(
            total=total, items=[_card(j, sc, st, tracked=seen.tracked) for j, sc, st in rows]
        )

    # matched: one posting per role (best score first), and skip roles already
    # tracked, saved, hidden or applied to through another posting
    unique = []
    taken: set[str] = set()
    for j, sc, st in (await db.execute(q)).all():
        key = role_key(j.company, j.title)
        if key in taken or key in seen.tracked or key in seen.acted:
            continue
        taken.add(key)
        unique.append((j, sc, st))
    page = unique[offset : offset + limit]
    return JobList(
        total=len(unique), items=[_card(j, sc, st, tracked=seen.tracked) for j, sc, st in page]
    )


@router.get("/runs/latest", response_model=RunOut | None)
async def latest_run(
    _: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> FetchRun | None:
    return await db.scalar(select(FetchRun).order_by(FetchRun.id.desc()).limit(1))


@router.post("/refresh", response_model=RefreshOut)
async def refresh(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> RefreshOut:
    """Queue a full fetch now (the worker runs it; poll /runs/latest)."""
    from app.tasks import run_job_pipeline

    await _profile(db, user)  # make sure there is something to score for
    running = await db.scalar(select(FetchRun).where(FetchRun.status == "running").limit(1))
    if running:
        return RefreshOut(queued=False, task_id=None)
    try:
        task_id = await run_job_pipeline.configure(queueing_lock="job_pipeline").defer_async()
    except AlreadyEnqueued:
        return RefreshOut(queued=False, task_id=None)
    return RefreshOut(queued=True, task_id=task_id)


@router.get("/{job_id}", response_model=JobDetail)
async def get_job(
    job_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> JobCard:
    profile = await _profile(db, user)
    row = (await db.execute(_card_query(profile, user).where(Job.id == job_id))).first()
    if row is None:
        raise HTTPException(404, "Job not found")
    job, sc, st = row
    tracked = (await seen_roles(db, user.id)).tracked
    return _card(job, sc, st, detail=True, tracked=tracked)


@router.put("/{job_id}/state", status_code=204)
async def set_state(
    job_id: int,
    body: StateIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Response:
    if await db.get(Job, job_id) is None:
        raise HTTPException(404, "Job not found")
    stmt = insert(JobState).values(user_id=user.id, job_id=job_id, status=body.status)
    await db.execute(
        stmt.on_conflict_do_update(
            index_elements=["user_id", "job_id"],
            set_={"status": body.status, "updated_at": func.now()},
        )
    )
    await db.commit()
    return Response(status_code=204)


@router.delete("/{job_id}/state", status_code=204)
async def clear_state(
    job_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    state = await db.get(JobState, (user.id, job_id))
    if state:
        await db.delete(state)
        await db.commit()
    return Response(status_code=204)
