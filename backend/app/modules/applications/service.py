"""Application tracker logic: moves with history, auto-ghosting, funnel statistics."""

from collections import defaultdict
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.applications.models import ACTIVE, FUNNEL, Application, ApplicationEvent
from app.modules.applications.schemas import GroupRate, StageCount, Stats, WeekCount
from app.modules.dashboard.services import POSITION_STEP, position_between
from app.modules.jobs.models import JobState

GHOST_AFTER = timedelta(days=21)


async def mark_job_applied(db: AsyncSession, user_id: int, job_id: int) -> None:
    """A tracked job leaves the daily digest and the "matched" list."""
    stmt = insert(JobState).values(user_id=user_id, job_id=job_id, status="applied")
    await db.execute(
        stmt.on_conflict_do_update(
            index_elements=["user_id", "job_id"],
            set_={"status": "applied", "updated_at": func.now()},
        )
    )


async def append_position(db: AsyncSession, user_id: int, status: str) -> float:
    last = await db.scalar(
        select(func.max(Application.position)).where(
            Application.user_id == user_id, Application.status == status
        )
    )
    return position_between(last, None) or POSITION_STEP


async def change_status(
    db: AsyncSession,
    app: Application,
    status: str,
    *,
    note: str | None = None,
    now: datetime | None = None,
) -> None:
    if status == app.status:
        return
    now = now or datetime.now(UTC)
    db.add(
        ApplicationEvent(
            application_id=app.id, from_status=app.status, to_status=status, at=now, note=note
        )
    )
    app.status = status
    app.status_changed_at = now
    if status == "applied" and app.applied_at is None:
        app.applied_at = now.date()


async def neighbour_pos(
    db: AsyncSession, user_id: int, app_id: int | None, status: str
) -> float | None:
    if app_id is None:
        return None
    return await db.scalar(
        select(Application.position).where(
            Application.id == app_id, Application.user_id == user_id, Application.status == status
        )
    )


async def mark_ghosted(db: AsyncSession, now: datetime | None = None) -> int:
    """Applications with no movement for 21 days and no planned next step -> ghosted."""
    now = now or datetime.now(UTC)
    stale = list(
        await db.scalars(
            select(Application).where(
                Application.status.in_(ACTIVE),
                Application.status_changed_at < now - GHOST_AFTER,
                (Application.next_action_at.is_(None)) | (Application.next_action_at < now.date()),
            )
        )
    )
    for app in stale:
        await change_status(db, app, "ghosted", note="авто: 21 день без движения", now=now)
        app.position = await append_position(db, app.user_id, "ghosted")
    await db.commit()
    return len(stale)


def _monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def reached_stages(app: Application, events: list[ApplicationEvent]) -> set[str]:
    """Funnel stages an application got to, including ones it left (rejected after interview)."""
    seen = {e.to_status for e in events} | {app.status}
    idx = max((FUNNEL.index(s) for s in seen if s in FUNNEL), default=-1)
    reached = set(FUNNEL[: idx + 1])
    if app.applied_at:
        reached.add("applied")
    return reached


async def stats(db: AsyncSession, user_id: int, today: date, weeks: int = 12) -> Stats:
    apps = list(await db.scalars(select(Application).where(Application.user_id == user_id)))
    events: dict[int, list[ApplicationEvent]] = defaultdict(list)
    if apps:
        for e in await db.scalars(
            select(ApplicationEvent).where(
                ApplicationEvent.application_id.in_([a.id for a in apps])
            )
        ):
            events[e.application_id].append(e)

    reached = {a.id: reached_stages(a, events[a.id]) for a in apps}
    applied = [a for a in apps if "applied" in reached[a.id]]
    responded = [a for a in applied if "screening" in reached[a.id]]

    funnel: list[StageCount] = []
    prev: int | None = None
    for stage in FUNNEL:
        n = sum(stage in reached[a.id] for a in apps)
        funnel.append(
            StageCount(stage=stage, count=n, rate_from_prev=round(n / prev, 3) if prev else None)
        )
        prev = n

    first_week = _monday(today) - timedelta(weeks=weeks - 1)
    weekly = {first_week + timedelta(weeks=i): [0, 0] for i in range(weeks)}
    for a in applied:
        day = a.applied_at or a.created_at.date()
        wk = _monday(day)
        if wk in weekly:
            weekly[wk][0] += 1
            weekly[wk][1] += a in responded

    def groups(key) -> list[GroupRate]:
        g: dict[str, list[int]] = defaultdict(lambda: [0, 0])
        for a in applied:
            g[key(a)][0] += 1
            g[key(a)][1] += a in responded
        return sorted(
            (
                GroupRate(key=k, applied=v[0], responded=v[1], rate=round(v[1] / v[0], 3))
                for k, v in g.items()
            ),
            key=lambda r: -r.applied,
        )

    this_week = _monday(today)
    return Stats(
        total=len(apps),
        active=sum(a.status in ACTIVE for a in apps),
        applied=len(applied),
        responded=len(responded),
        response_rate=round(len(responded) / len(applied), 3) if applied else 0.0,
        offers=sum("offer" in reached[a.id] for a in apps),
        rejected=sum(a.status == "rejected" for a in apps),
        ghosted=sum(a.status == "ghosted" for a in apps),
        applied_this_week=sum(
            _monday(a.applied_at or a.created_at.date()) == this_week for a in applied
        ),
        funnel=funnel,
        weekly=[WeekCount(week=k, applied=v[0], responded=v[1]) for k, v in weekly.items()],
        by_source=groups(lambda a: a.source),
        by_resume=groups(
            lambda a: "ATS-резюме из LifeOS" if a.resume_id else "без резюме из LifeOS"
        ),
    )
