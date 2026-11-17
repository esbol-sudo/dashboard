"""Resume Forge API: master resume, generation, results; Google Drive connection."""

from datetime import UTC, datetime, timedelta
from typing import Literal

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.config import settings
from app.db import get_session
from app.modules.jobs.models import Job
from app.modules.resumes import google
from app.modules.resumes.models import GoogleAccount, MasterResumeRow, TailoredResume
from app.modules.resumes.render import master_as_tailored, render_html
from app.modules.resumes.schemas import (
    GenerateIn,
    GoogleStatus,
    MasterResume,
    PreviewIn,
    PreviewOut,
    ResumeConfig,
    ResumeDetail,
    ResumeOut,
    ResumeStyle,
    Tailored,
)
from app.modules.resumes.service import load_master, load_style

router = APIRouter(prefix="/resumes", tags=["resumes"])
google_router = APIRouter(prefix="/google", tags=["google"])

oauth = OAuth()
oauth.register(
    name="google_drive",
    server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
    client_id=settings.google_client_id,
    client_secret=settings.google_client_secret,
    client_kwargs={"scope": google.SCOPES},
)


def _out(row: TailoredResume, job: Job | None, detail: bool = False) -> ResumeOut:
    data = ResumeOut.model_validate(row).model_dump()
    data.update(job_title=job.title if job else None, job_company=job.company if job else None)
    return ResumeDetail(**data, html=row.html) if detail else ResumeOut(**data)


# ------------------------------------------------------------------ master


@router.get("/config", response_model=ResumeConfig)
async def resume_config() -> ResumeConfig:
    return ResumeConfig(
        llm_configured=bool(settings.anthropic_api_key), model=settings.llm_model_resume
    )


@router.get("/master", response_model=MasterResume | None)
async def get_master(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> MasterResume | None:
    row = await db.get(MasterResumeRow, user.id)
    return MasterResume.model_validate(row.data) if row else None


@router.put("/master", response_model=MasterResume)
async def put_master(
    body: MasterResume, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> MasterResume:
    data = body.model_dump()
    stmt = insert(MasterResumeRow).values(user_id=user.id, data=data)
    await db.execute(stmt.on_conflict_do_update(index_elements=["user_id"], set_={"data": data}))
    await db.commit()
    return body


@router.post("/master/preview", response_model=PreviewOut)
async def preview_master(body: PreviewIn) -> PreviewOut:
    """Render an (unsaved) master resume with a style: the full resume, every bullet."""
    return PreviewOut(html=render_html(body.master, master_as_tailored(body.master), body.style))


@router.get("/style", response_model=ResumeStyle)
async def get_style(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeStyle:
    return await load_style(db, user.id)


@router.put("/style", response_model=ResumeStyle)
async def put_style(
    body: ResumeStyle, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeStyle:
    row = await db.get(MasterResumeRow, user.id)
    if row is None:
        raise HTTPException(409, "Save the master resume first")
    row.style = body.model_dump()
    await db.commit()
    return body


# ------------------------------------------------------------------ generation


@router.post("/generate", response_model=ResumeOut, status_code=202)
async def generate(
    body: GenerateIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeOut:
    from app.tasks import generate_resume

    job = await db.get(Job, body.job_id)
    if job is None:
        raise HTTPException(404, "Job not found")
    if await db.get(MasterResumeRow, user.id) is None:
        raise HTTPException(409, "Fill in the master resume first")
    row = TailoredResume(
        user_id=user.id, job_id=job.id, status="queued", model=settings.llm_model_resume
    )
    db.add(row)
    await db.commit()
    await generate_resume.defer_async(resume_id=row.id)
    return _out(row, job)


@router.get("", response_model=list[ResumeOut])
async def list_resumes(
    job_id: int | None = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[ResumeOut]:
    q = (
        select(TailoredResume, Job)
        .outerjoin(Job, Job.id == TailoredResume.job_id)
        .where(TailoredResume.user_id == user.id)
        .order_by(TailoredResume.id.desc())
        .limit(200)
    )
    if job_id is not None:
        q = q.where(TailoredResume.job_id == job_id)
    return [_out(r, j) for r, j in (await db.execute(q)).all()]


async def _owned(db: AsyncSession, resume_id: int, user: User) -> TailoredResume:
    row = await db.get(TailoredResume, resume_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(404, "Resume not found")
    return row


@router.get("/{resume_id}", response_model=ResumeDetail)
async def get_resume(
    resume_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeOut:
    row = await _owned(db, resume_id, user)
    job = await db.get(Job, row.job_id) if row.job_id else None
    return _out(row, job, detail=True)


@router.post("/{resume_id}/retry", response_model=ResumeOut, status_code=202)
async def retry(
    resume_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeOut:
    """Re-run a failed generation or a failed Drive upload (LLM is not re-billed if done)."""
    from app.tasks import generate_resume

    row = await _owned(db, resume_id, user)
    stale = row.updated_at < datetime.now(UTC) - timedelta(minutes=10)
    if row.status in ("queued", "tailoring", "uploading") and not stale:
        raise HTTPException(409, "Generation is already running")
    row.status, row.error = "queued", None
    await db.commit()
    await db.refresh(row)  # updated_at is set by the database
    await generate_resume.defer_async(resume_id=row.id)
    job = await db.get(Job, row.job_id) if row.job_id else None
    return _out(row, job)


@router.post("/{resume_id}/restyle", response_model=ResumeOut, status_code=202)
async def restyle(
    resume_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ResumeOut:
    """Re-render a generated resume with the current style and upload a fresh Doc + PDF.

    No LLM call: the tailored content is reused as is.
    """
    from app.tasks import generate_resume

    row = await _owned(db, resume_id, user)
    master = await load_master(db, user.id)
    if row.content is None or master is None:
        raise HTTPException(409, "This resume has no content to restyle yet")
    if row.status in ("queued", "tailoring", "uploading"):
        raise HTTPException(409, "Generation is already running")
    row.html = render_html(
        master, Tailored.model_validate(row.content), await load_style(db, user.id)
    )
    row.status, row.error = "queued", None
    row.doc_id = row.doc_url = row.pdf_id = row.pdf_url = None
    await db.commit()
    await db.refresh(row)
    await generate_resume.defer_async(resume_id=row.id)
    job = await db.get(Job, row.job_id) if row.job_id else None
    return _out(row, job)


@router.delete("/{resume_id}", status_code=204)
async def delete_resume(
    resume_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    """Removes the record only; files in Google Drive are left untouched."""
    await db.delete(await _owned(db, resume_id, user))
    await db.commit()
    return Response(status_code=204)


# ------------------------------------------------------------------ Google


@google_router.get("/status", response_model=GoogleStatus)
async def google_status(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> GoogleStatus:
    acc = await db.get(GoogleAccount, user.id)
    return GoogleStatus(
        configured=bool(settings.google_client_id and settings.google_client_secret),
        connected=acc is not None,
        email=acc.email if acc else None,
        folder_url=google.folder_url(acc.folder_id) if acc else None,
        calendar=google.has_calendar(acc.scopes) if acc else False,
    )


@google_router.get("/connect")
async def google_connect(
    request: Request,
    feature: Literal["drive", "calendar"] = "drive",
    _: User = Depends(current_user),
):
    if not settings.google_client_id:
        raise HTTPException(500, "GOOGLE_CLIENT_ID is not set in .env")
    redirect_uri = f"{settings.public_url.rstrip('/')}/api/google/callback"
    request.session["google_feature"] = feature
    scope = google.SCOPES
    if feature == "calendar":
        scope = " ".join([scope, *google.CALENDAR_SCOPES])
    # offline + consent: Google returns a refresh token every time we connect;
    # include_granted_scopes keeps Drive when Calendar is added and vice versa
    return await oauth.google_drive.authorize_redirect(
        request,
        redirect_uri,
        scope=scope,
        access_type="offline",
        prompt="consent",
        include_granted_scopes="true",
    )


@google_router.get("/callback")
async def google_callback(
    request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
):
    try:
        token = await oauth.google_drive.authorize_access_token(request)
    except OAuthError as e:
        raise HTTPException(400, f"OAuth error: {e.error}") from e
    refresh = token.get("refresh_token")
    if not refresh:
        raise HTTPException(
            400, "Google returned no refresh token: revoke access and connect again"
        )
    granted = token.get("scope", "")
    feature = request.session.pop("google_feature", "drive")
    if feature == "calendar" and not google.has_calendar(granted):
        raise HTTPException(
            400,
            "Calendar access was not granted: tick the Calendar checkboxes on the Google screen",
        )
    if feature == "drive" and google.DRIVE_SCOPE not in granted:
        raise HTTPException(
            400, "Google Drive access was not granted: tick the Drive checkbox on the Google screen"
        )
    email = (token.get("userinfo") or {}).get("email")
    acc = await db.get(GoogleAccount, user.id)
    if acc is None:
        db.add(
            GoogleAccount(
                user_id=user.id,
                email=email,
                refresh_token_enc=google.encrypt(refresh),
                scopes=granted,
            )
        )
    else:
        acc.email, acc.refresh_token_enc, acc.scopes = email, google.encrypt(refresh), granted
    await db.commit()
    page = "/calendar" if feature == "calendar" else "/resumes"
    return RedirectResponse(f"{page}?google=connected")


@google_router.post("/disconnect", status_code=204)
async def google_disconnect(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    acc = await db.get(GoogleAccount, user.id)
    if acc:
        await db.delete(acc)
        await db.commit()
    return Response(status_code=204)
