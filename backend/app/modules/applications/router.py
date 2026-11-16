"""Application tracker API: board CRUD, status moves with history, reminders, funnel stats."""

from datetime import UTC, date, datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.applications import service
from app.modules.applications.models import Application, ApplicationEvent
from app.modules.applications.schemas import (
    AppCreate,
    AppDetail,
    AppMove,
    AppOut,
    AppPatch,
    EventOut,
    Stats,
)
from app.modules.dashboard.services import POSITION_STEP, position_between
from app.modules.jobs.models import Job, JobState
from app.modules.jobs.roles import role_key, seen_roles
from app.modules.resumes.models import TailoredResume

router = APIRouter(prefix="/applications", tags=["applications"])


async def _owned(db: AsyncSession, app_id: int, user: User) -> Application:
    app = await db.get(Application, app_id)
    if app is None or app.user_id != user.id:
        raise HTTPException(404, "Application not found")
    return app


async def _out(db: AsyncSession, app: Application) -> AppOut:
    out = AppOut.model_validate(app)
    if app.resume_id:
        out.resume_doc_url = await db.scalar(
            select(TailoredResume.doc_url).where(TailoredResume.id == app.resume_id)
        )
    return out


@router.get("", response_model=list[AppOut])
async def list_apps(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[AppOut]:
    rows = (
        await db.execute(
            select(Application, TailoredResume.doc_url)
            .outerjoin(TailoredResume, TailoredResume.id == Application.resume_id)
            .where(Application.user_id == user.id)
            .order_by(Application.status, Application.position)
        )
    ).all()
    out = []
    for app, doc_url in rows:
        item = AppOut.model_validate(app)
        item.resume_doc_url = doc_url
        out.append(item)
    return out


@router.post("", response_model=AppOut, status_code=201)
async def create_app(
    body: AppCreate, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> AppOut:
    data: dict = {}
    if body.job_id is not None:
        job = await db.get(Job, body.job_id)
        if job is None:
            raise HTTPException(404, "Job not found")

        resume_id = await db.scalar(
            select(TailoredResume.id)
            .where(
                TailoredResume.user_id == user.id,
                TailoredResume.job_id == job.id,
                TailoredResume.status == "done",
            )
            .order_by(TailoredResume.id.desc())
            .limit(1)
        )
        data = dict(
            job_id=job.id,
            company=job.company,
            title=job.title,
            url=job.url,
            location=job.location,
            source=job.source,
            resume_id=resume_id,
        )
        await service.mark_job_applied(db, user.id, job.id)
    else:
        data = dict(company=body.company, title=body.title, url=body.url, location=body.location)

    # one application per role: the same role posted on another board or in another
    # city is still the same application
    stage = (await seen_roles(db, user.id)).tracked.get(role_key(data["company"], data["title"]))
    if stage is not None:
        raise HTTPException(409, f"Already in the tracker ({stage})")

    app = Application(
        user_id=user.id,
        status="saved",
        position=await service.append_position(db, user.id, body.status),
        **data,
    )
    db.add(app)
    await db.flush()
    db.add(
        ApplicationEvent(application_id=app.id, from_status=None, to_status="saved", note="created")
    )
    if body.status != "saved":
        await service.change_status(db, app, body.status)
    await db.commit()
    await db.refresh(app)
    return await _out(db, app)


@router.get("/stats", response_model=Stats)
async def get_stats(
    today: date | None = None,
    weeks: int = 12,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Stats:
    return await service.stats(db, user.id, today or date.today(), max(1, min(weeks, 52)))


@router.get("/reminders", response_model=list[AppOut])
async def reminders(
    today: date | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[AppOut]:
    """Next actions due today or overdue, on applications that are still open."""
    day = today or date.today()
    apps = await db.scalars(
        select(Application)
        .where(
            Application.user_id == user.id,
            Application.next_action_at.is_not(None),
            Application.next_action_at <= day,
            Application.status.not_in(["rejected", "ghosted"]),
        )
        .order_by(Application.next_action_at)
    )
    return [AppOut.model_validate(a) for a in apps]


@router.get("/{app_id}", response_model=AppDetail)
async def get_app(
    app_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> AppDetail:
    app = await _owned(db, app_id, user)
    events = await db.scalars(
        select(ApplicationEvent)
        .where(ApplicationEvent.application_id == app.id)
        .order_by(ApplicationEvent.at, ApplicationEvent.id)
    )
    base = await _out(db, app)
    return AppDetail(**base.model_dump(), events=[EventOut.model_validate(e) for e in events])


@router.patch("/{app_id}", response_model=AppOut)
async def update_app(
    app_id: int,
    body: AppPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> AppOut:
    app = await _owned(db, app_id, user)
    patch = body.model_dump(exclude_unset=True)
    if patch.get("resume_id") is not None:
        owner = await db.scalar(
            select(TailoredResume.user_id).where(TailoredResume.id == patch["resume_id"])
        )
        if owner != user.id:
            raise HTTPException(404, "Resume not found")
    for k, v in patch.items():
        setattr(app, k, v)
    await db.commit()
    await db.refresh(app)
    return await _out(db, app)


@router.post("/{app_id}/move", response_model=AppOut)
async def move_app(
    app_id: int,
    body: AppMove,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> AppOut:
    app = await _owned(db, app_id, user)
    if app_id in (body.after_id, body.before_id):
        raise HTTPException(400, "A card cannot be its own neighbour")
    above = await service.neighbour_pos(db, user.id, body.after_id, body.status)
    below = await service.neighbour_pos(db, user.id, body.before_id, body.status)
    if (body.after_id and above is None) or (body.before_id and below is None):
        raise HTTPException(400, "The neighbour card is not in the target column")
    pos: float | None
    if body.after_id is None and body.before_id is None:
        pos = await service.append_position(db, user.id, body.status)
    else:
        pos = position_between(above, below)
        if pos is None:  # gap exhausted: renumber the column and retry
            siblings = await db.scalars(
                select(Application)
                .where(
                    Application.user_id == user.id,
                    Application.status == body.status,
                    Application.id != app.id,
                )
                .order_by(Application.position)
            )
            for i, s in enumerate(siblings):
                s.position = (i + 1) * POSITION_STEP
            await db.flush()
            above = await service.neighbour_pos(db, user.id, body.after_id, body.status)
            below = await service.neighbour_pos(db, user.id, body.before_id, body.status)
            pos = position_between(above, below) or POSITION_STEP
    await service.change_status(db, app, body.status, note=body.note, now=datetime.now(UTC))
    app.position = pos if pos is not None else POSITION_STEP
    await db.commit()
    await db.refresh(app)
    return await _out(db, app)


@router.delete("/{app_id}", status_code=204)
async def delete_app(
    app_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    app = await _owned(db, app_id, user)
    if app.job_id is not None:
        # removed from the tracker -> the job may show up in lists again
        state = await db.get(JobState, (user.id, app.job_id))
        if state is not None and state.status == "applied":
            await db.delete(state)
    await db.delete(app)
    await db.commit()
    return Response(status_code=204)
