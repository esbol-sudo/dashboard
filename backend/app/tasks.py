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


# ------------------------------------------------------------------ push notifications


@task_app.task(name="push.timer", queue="default", retry=1)
async def push_timer(user_id: int, token: str, title: str, body: str) -> int:
    """Focus-timer alarm, scheduled for the moment a block ends."""
    from app.db import SessionLocal
    from app.modules.push.service import fire_timer

    async with SessionLocal() as db:
        return await fire_timer(db, user_id, token, title, body)


@task_app.periodic(cron="*/5 * * * *", periodic_id="push_calendar")
@task_app.task(name="push.calendar", queue="default", queueing_lock="push_calendar")
async def push_calendar(timestamp: int | None = None) -> int:
    """Push before Google Calendar events start."""
    from app.db import SessionLocal
    from app.modules.push.service import calendar_reminders

    async with SessionLocal() as db:
        return await calendar_reminders(db)


@task_app.periodic(cron="0 * * * *", periodic_id="push_daily")
@task_app.task(name="push.daily", queue="default", queueing_lock="push_daily")
async def push_daily(timestamp: int | None = None) -> int:
    """Hourly: 8:00 local morning summary, 20:00 local habits reminder."""
    from app.db import SessionLocal
    from app.modules.push.service import daily_reminders, forget_old_sent

    async with SessionLocal() as db:
        n = await daily_reminders(db)
        await forget_old_sent(db)
        return n


# Planned (Phase 5), UTC:
#   system.backup_db    0 8 * * *   - pg_dump -> S3
