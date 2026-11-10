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


# Planned schedule (Phase 2-5), all times in UTC:
#   jobs.fetch_all      0 6 * * *   - pull vacancies from every source
#   jobs.build_digest   0 7 * * *   - score + pick top DAILY_JOBS_LIMIT
#   apps.mark_ghosted   0 8 * * *   - stale applications -> Ghosted
#   system.backup_db    0 3 * * *   - pg_dump -> S3
