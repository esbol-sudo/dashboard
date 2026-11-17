"""Resume generation pipeline (runs in the worker): tailor -> repair -> render -> Drive."""

import logging
import re
from collections.abc import Awaitable, Callable
from datetime import date

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.jobs.models import Job
from app.modules.resumes import google
from app.modules.resumes.models import GoogleAccount, MasterResumeRow, TailoredResume
from app.modules.resumes.render import page_margins_pt, render_html, render_text
from app.modules.resumes.schemas import MasterResume, ResumeStyle, Tailored
from app.modules.resumes.tailor import TailorError, TailorResult, tailor
from app.modules.resumes.validate import repair, report

log = logging.getLogger("app.resumes.service")

TailorFn = Callable[..., Awaitable[TailorResult]]


def doc_name(master: MasterResume, job: Job | None, when: date) -> str:
    who = master.basics.name
    if job is None:
        return f"{who} - Resume - {when}"
    title = re.sub(r"\s+", " ", job.title).strip()[:80]
    return f"{who} - {job.company} - {title} - {when}"


async def load_master(db: AsyncSession, user_id: int) -> MasterResume | None:
    row = await db.get(MasterResumeRow, user_id)
    return MasterResume.model_validate(row.data) if row else None


async def load_style(db: AsyncSession, user_id: int) -> ResumeStyle:
    row = await db.get(MasterResumeRow, user_id)
    return ResumeStyle.model_validate(row.style) if row and row.style else ResumeStyle()


async def export_to_drive(
    db: AsyncSession,
    row: TailoredResume,
    master: MasterResume,
    job: Job | None,
    http: httpx.AsyncClient,
) -> None:
    account = await db.get(GoogleAccount, row.user_id)
    if account is None:
        return  # not connected: the resume stays viewable in the app
    if not row.html:
        raise google.GoogleError("no HTML to upload")
    row.status = "uploading"
    await db.commit()

    drive = google.Drive(google.decrypt(account.refresh_token_enc), http)
    folder = await drive.ensure_folder(account.folder_id)
    if folder != account.folder_id:
        account.folder_id = folder
    name = doc_name(master, job, row.created_at.date())
    doc = await drive.upload_html_as_doc(row.html, name, folder)
    row.doc_id, row.doc_url = doc.id, doc.url
    try:
        await drive.set_margins(doc.id, *page_margins_pt(row.html))
    except google.GoogleError as e:  # e.g. Docs API not enabled: keep Docs' 1-inch default
        log.warning("resume %s: page margins not set: %s", row.id, e)
    pdf = await drive.upload_pdf(await drive.export_pdf(doc.id), f"{name}.pdf", folder)
    row.pdf_id, row.pdf_url = pdf.id, pdf.url


async def generate(
    db: AsyncSession,
    resume_id: int,
    tailor_fn: TailorFn = tailor,
    http: httpx.AsyncClient | None = None,
) -> TailoredResume:
    row = await db.get(TailoredResume, resume_id)
    if row is None:
        raise ValueError(f"resume {resume_id} not found")
    row.attempts += 1
    row.status, row.error = "tailoring", None
    await db.commit()

    own_http = http is None
    http = http or httpx.AsyncClient(timeout=60)
    try:
        master = await load_master(db, row.user_id)
        if master is None:
            raise TailorError("no master resume yet: fill it in on the Resumes page")
        job = await db.get(Job, row.job_id) if row.job_id else None
        if job is None or not job.description:
            raise TailorError("the job has no description, cannot tailor a resume to it")

        if row.content is None:  # retries after a Drive failure skip the paid LLM call
            result = await tailor_fn(master, job.title, job.company, job.location, job.description)
            fixed, warnings = repair(result.tailored, master)
            row.content = fixed.model_dump()
            row.model, row.usage, row.cost_usd = result.model, result.usage, result.cost_usd
            row.html = render_html(master, fixed, await load_style(db, row.user_id))
            row.report = report(fixed, render_text(master, fixed), warnings).model_dump()
            await db.commit()

        try:
            await export_to_drive(db, row, master, job, http)
        except (google.GoogleError, httpx.HTTPError) as e:
            row.status, row.error = (
                "done",
                f"resume is ready, but the Google Drive upload failed: {e}",
            )
        else:
            row.status = "done"
    except TailorError as e:
        row.status, row.error = "error", str(e)
    except Exception as e:  # keep the row informative, then let the task log it
        log.exception("resume %s failed", resume_id)
        row.status, row.error = "error", f"{type(e).__name__}: {e}"[:1000]
    finally:
        await db.commit()
        if own_http:
            await http.aclose()
    return row


def preview_text(row: TailoredResume, master: MasterResume) -> str | None:
    return render_text(master, Tailored.model_validate(row.content)) if row.content else None


async def latest_for_job(db: AsyncSession, user_id: int, job_id: int) -> TailoredResume | None:
    return await db.scalar(
        select(TailoredResume)
        .where(TailoredResume.user_id == user_id, TailoredResume.job_id == job_id)
        .order_by(TailoredResume.id.desc())
        .limit(1)
    )
