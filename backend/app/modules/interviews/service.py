"""Runs the AI jobs (company brief, round prep) and stores their results."""

import logging
from datetime import UTC, datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.interviews import ai
from app.modules.interviews.models import (
    STAGES,
    CandidateProfile,
    InterviewProcess,
    InterviewRound,
)

log = logging.getLogger("app.interviews")

Kind = Literal["brief", "prep"]
CHICAGO = "America/Chicago"


def _fmt_when(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    from zoneinfo import ZoneInfo

    return dt.astimezone(ZoneInfo(CHICAGO)).strftime("%a %b %-d, %Y %-I:%M %p Central")


async def run_brief(db: AsyncSession, process_id: int) -> bool:
    p = await db.get(InterviewProcess, process_id)
    if p is None:
        return False
    try:
        r = await ai.company_brief(p.company, p.role, p.job_url, p.job_description, p.notes)
    except ai.AIError as e:
        p.brief_status, p.brief_error = "error", str(e)
    except Exception as e:  # keep the UI out of a forever-"running" state
        log.exception("brief %s failed", process_id)
        p.brief_status, p.brief_error = "error", f"unexpected error: {type(e).__name__}"
    else:
        p.brief, p.brief_sources = r.markdown, r.sources
        p.brief_status, p.brief_error, p.brief_at = "done", None, datetime.now(UTC)
    await db.commit()
    return p.brief_status == "done"


async def run_prep(db: AsyncSession, round_id: int) -> bool:
    rnd = await db.get(InterviewRound, round_id)
    if rnd is None:
        return False
    p = await db.get(InterviewProcess, rnd.process_id)
    assert p is not None
    profile = await db.get(CandidateProfile, p.user_id)
    others = await db.scalars(
        select(InterviewRound)
        .where(InterviewRound.process_id == p.id, InterviewRound.id != rnd.id)
        .order_by(InterviewRound.scheduled_at.nulls_last(), InterviewRound.id)
    )
    order = {s: i for i, s in enumerate(STAGES)}
    previous = [
        f"- {o.title} ({o.result}): {o.notes or 'no notes'}"
        for o in others
        if order.get(o.stage, 0) <= order.get(rnd.stage, 0) and (o.notes or o.result != "pending")
    ]
    ctx = ai.PrepContext(
        company=p.company,
        role=p.role,
        stage=rnd.stage,
        round_title=rnd.title,
        scheduled=_fmt_when(rnd.scheduled_at),
        duration_min=rnd.duration_min,
        interviewers=rnd.interviewers,
        format=rnd.format,
        round_notes=rnd.notes,
        job_description=p.job_description,
        process_notes=p.notes,
        brief=p.brief,
        background=profile.background if profile else None,
        previous=previous,
    )
    try:
        r = await ai.stage_prep(ctx)
    except ai.AIError as e:
        rnd.prep_status, rnd.prep_error = "error", str(e)
    except Exception as e:
        log.exception("prep %s failed", round_id)
        rnd.prep_status, rnd.prep_error = "error", f"unexpected error: {type(e).__name__}"
    else:
        rnd.prep, rnd.prep_sources = r.markdown, r.sources
        rnd.prep_status, rnd.prep_error, rnd.prep_at = "done", None, datetime.now(UTC)
    await db.commit()
    return rnd.prep_status == "done"


async def run(db: AsyncSession, kind: Kind, obj_id: int) -> bool:
    return await (run_brief(db, obj_id) if kind == "brief" else run_prep(db, obj_id))
