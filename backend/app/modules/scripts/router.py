"""Scripts: recruiter messages, application-form answers and screening-call notes.

Templates use {{placeholders}}; /scripts/context returns the values for a chosen job
or application (from the master resume and search profile), and the UI fills them in.
/scripts/{id}/tailor asks Claude to rewrite one script for a specific job.
"""

from datetime import datetime
from typing import Literal

import anthropic
from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.config import settings
from app.db import get_session
from app.modules.applications.models import Application
from app.modules.jobs.models import Job, SearchProfile
from app.modules.resumes.service import load_master
from app.modules.scripts.defaults import DEFAULT_SCRIPTS
from app.modules.scripts.models import Script

router = APIRouter(prefix="/scripts", tags=["scripts"])

Category = Literal["recruiter", "application", "screening"]


class ScriptIn(BaseModel):
    category: Category
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=20_000)


class ScriptPatch(BaseModel):
    category: Category | None = None
    title: str | None = Field(default=None, min_length=1, max_length=200)
    body: str | None = Field(default=None, min_length=1, max_length=20_000)


class ScriptOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    category: Category
    title: str
    body: str
    position: int
    updated_at: datetime


class TailorIn(BaseModel):
    application_id: int | None = None
    job_id: int | None = None
    # extra instructions, e.g. "keep it under 120 words"
    note: str | None = Field(default=None, max_length=500)


class TailorOut(BaseModel):
    text: str
    model: str


def _money(v: int | None) -> str | None:
    return f"${v:,}" if v else None


async def _seed(db: AsyncSession, user: User) -> None:
    db.add_all(
        Script(user_id=user.id, category=c, title=t, body=b, position=i)
        for i, (c, t, b) in enumerate(DEFAULT_SCRIPTS)
    )
    await db.flush()


@router.get("", response_model=list[ScriptOut])
async def list_scripts(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[Script]:
    rows = list(
        await db.scalars(
            select(Script).where(Script.user_id == user.id).order_by(Script.position, Script.id)
        )
    )
    if not rows:  # first visit: starter set
        await _seed(db, user)
        await db.commit()
        return await list_scripts(user, db)
    return rows


@router.post("", response_model=ScriptOut, status_code=201)
async def create_script(
    body: ScriptIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Script:
    pos = await db.scalar(
        select(func.coalesce(func.max(Script.position), -1) + 1).where(Script.user_id == user.id)
    )
    s = Script(user_id=user.id, position=pos, **body.model_dump())
    db.add(s)
    await db.commit()
    await db.refresh(s)
    return s


async def _owned(db: AsyncSession, script_id: int, user: User) -> Script:
    s = await db.get(Script, script_id)
    if s is None or s.user_id != user.id:
        raise HTTPException(404, "Script not found")
    return s


@router.patch("/{script_id}", response_model=ScriptOut)
async def update_script(
    script_id: int,
    body: ScriptPatch,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Script:
    s = await _owned(db, script_id, user)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(s, k, v)
    await db.commit()
    await db.refresh(s)
    return s


@router.delete("/{script_id}", status_code=204)
async def delete_script(
    script_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, script_id, user))
    await db.commit()
    return Response(status_code=204)


async def _target(
    db: AsyncSession, user: User, application_id: int | None, job_id: int | None
) -> tuple[str | None, str | None, str | None]:
    """(company, role, job description) of the chosen application or job."""
    if application_id is not None:
        app = await db.get(Application, application_id)
        if app is None or app.user_id != user.id:
            raise HTTPException(404, "Application not found")
        job = await db.get(Job, app.job_id) if app.job_id else None
        return app.company, app.title, job.description if job else None
    if job_id is not None:
        job = await db.get(Job, job_id)
        if job is None:
            raise HTTPException(404, "Job not found")
        return job.company, job.title, job.description
    return None, None, None


@router.get("/context", response_model=dict[str, str])
async def context(
    application_id: int | None = None,
    job_id: int | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> dict[str, str]:
    """Placeholder values known to the app. Missing keys stay as {{key}} in the UI."""
    values: dict[str, str | None] = {}
    master = await load_master(db, user.id)
    if master:
        b = master.basics
        values.update(
            full_name=b.name,
            first_name=b.name.split()[0] if b.name else None,
            headline=b.headline,
            email=b.email,
            phone=b.phone,
            linkedin=b.linkedin,
            location=b.location,
            work_authorization=b.work_authorization,
            summary=master.summary,
        )
    profile = await db.scalar(select(SearchProfile).where(SearchProfile.user_id == user.id))
    if profile:
        values.update(
            target_salary=_money(profile.target_salary), min_salary=_money(profile.min_salary)
        )
    company, role, _ = await _target(db, user, application_id, job_id)
    values.update(company=company, role=role)
    return {k: v for k, v in values.items() if v}


TAILOR_RULES = """\
You adapt a job-search message or answer for one specific job. Rules:
- Use only facts from the CANDIDATE section. Never invent employers, numbers, tools or
  experience. If the template asks for a fact the candidate doesn't have, leave a short
  [bracketed note] instead.
- Replace [bracketed notes] and {{placeholders}} with real content where the facts allow.
- Mirror the job's terminology where it is truthful. Keep the template's purpose, tone and
  rough length. Plain text only, ready to paste. US English.
- Output only the final text, no preamble."""


@router.post("/{script_id}/tailor", response_model=TailorOut)
async def tailor_script(
    script_id: int,
    body: TailorIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> TailorOut:
    s = await _owned(db, script_id, user)
    if not settings.anthropic_api_key:
        raise HTTPException(409, "ANTHROPIC_API_KEY is not set in .env")
    master = await load_master(db, user.id)
    if master is None:
        raise HTTPException(409, "Fill in the master resume first")
    company, role, description = await _target(db, user, body.application_id, body.job_id)
    if company is None:
        raise HTTPException(400, "Pick a job or an application to tailor for")
    ctx = await context(body.application_id, body.job_id, user, db)

    user_msg = (
        f"TEMPLATE ({s.title}):\n{s.body}\n\n"
        f"KNOWN VALUES: {ctx}\n\n"
        f"JOB: {role} at {company}\n{(description or 'No description available.')[:12000]}"
        + (f"\n\nEXTRA INSTRUCTIONS: {body.note}" if body.note else "")
    )
    client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    try:
        response = await client.beta.messages.create(
            model=settings.llm_model_resume,
            max_tokens=4000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            cache_control={"type": "ephemeral"},
            output_config={"effort": "low"},
            system=TAILOR_RULES
            + "\n\nCANDIDATE (master resume):\n"
            + master.model_dump_json(indent=1),
            messages=[{"role": "user", "content": user_msg}],
        )
    except anthropic.APIStatusError as e:
        raise HTTPException(502, f"Anthropic API {e.status_code}: {e.message}") from e
    except anthropic.APIConnectionError as e:
        raise HTTPException(502, "Cannot reach the Anthropic API") from e
    if response.stop_reason == "refusal":
        raise HTTPException(502, "The model declined this request")
    text = "".join(b.text for b in response.content if b.type == "text").strip()
    if not text:
        raise HTTPException(502, "Empty model response")
    return TailorOut(text=text, model=response.model or settings.llm_model_resume)
