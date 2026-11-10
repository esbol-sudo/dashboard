"""Procrastinate: Postgres-backed task queue + periodic (cron) tasks.

The API only *defers* tasks; the `worker` container executes them.
Queues: "default" (misc), "jobs" (scraping/scoring, Phase 2), "resumes" (LLM + Google, Phase 3).
"""

import logging

from procrastinate import App, PsycopgConnector

from app.config import settings

log = logging.getLogger("app.tasks")

task_app = App(connector=PsycopgConnector(conninfo=settings.psycopg_dsn))

QUEUES = ["default", "jobs", "resumes"]


@task_app.task(name="system.echo", queue="default", retry=3)
async def echo(message: str) -> str:
    """Smoke-test task: POST /api/system/echo defers it, the worker logs it."""
    log.info("echo: %s", message)
    return message


@task_app.periodic(cron="*/30 * * * *", periodic_id="heartbeat")
@task_app.task(name="system.heartbeat", queue="default")
async def heartbeat(timestamp: int) -> None:
    log.info("heartbeat ts=%s", timestamp)


# 11:00 UTC = 05:00 CST / 06:00 CDT: the digest is ready before an Austin morning.
@task_app.periodic(cron="0 11 * * *", periodic_id="job_pipeline")
@task_app.task(name="jobs.run_pipeline", queue="jobs", queueing_lock="job_pipeline")
async def run_job_pipeline(timestamp: int | None = None) -> dict:
    """Fetch all sources, score against every search profile, build today's digest."""
    from app.db import SessionLocal
    from app.modules.jobs.pipeline import run_pipeline

    async with SessionLocal() as db:
        run = await run_pipeline(db)
        return {"run_id": run.id, "status": run.status}


@task_app.task(name="resumes.generate", queue="resumes", retry=0)
async def generate_resume(resume_id: int) -> dict:
    """Tailor the master resume to a job (Claude), render it, upload to Google Drive."""
    from app.db import SessionLocal
    from app.modules.resumes.service import generate

    async with SessionLocal() as db:
        row = await generate(db, resume_id)
        return {"resume_id": row.id, "status": row.status}


@task_app.periodic(cron="0 12 * * *", periodic_id="mark_ghosted")
@task_app.task(name="apps.mark_ghosted", queue="default")
async def mark_ghosted(timestamp: int | None = None) -> int:
    """Applications with no movement for 21 days and no planned next step -> Ghosted."""
    from app.db import SessionLocal
    from app.modules.applications.service import mark_ghosted as run

    async with SessionLocal() as db:
        return await run(db)


# Planned (Phase 5), UTC:
#   system.backup_db    0 8 * * *   - pg_dump -> S3
