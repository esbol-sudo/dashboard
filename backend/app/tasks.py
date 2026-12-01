"""Procrastinate: Postgres-backed task queue + periodic (cron) tasks.

The API only *defers* tasks; the `worker` container executes them.
Queues: "default" (everything: heartbeat, push notifications).
"""

import logging

from procrastinate import App, PsycopgConnector

from app.config import settings

log = logging.getLogger("app.tasks")

task_app = App(connector=PsycopgConnector(conninfo=settings.psycopg_dsn))

QUEUES = ["default"]


@task_app.task(name="system.echo", queue="default", retry=3)
async def echo(message: str) -> str:
    """Smoke-test task: POST /api/system/echo defers it, the worker logs it."""
    log.info("echo: %s", message)
    return message


@task_app.periodic(cron="*/30 * * * *", periodic_id="heartbeat")
@task_app.task(name="system.heartbeat", queue="default")
async def heartbeat(timestamp: int) -> None:
    log.info("heartbeat ts=%s", timestamp)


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


@task_app.periodic(cron="5 * * * *", periodic_id="projects_daily")
@task_app.task(name="projects.daily", queue="default", queueing_lock="projects_daily")
async def projects_daily(timestamp: int | None = None) -> int:
    """At 4 AM Austin time: sync Teams sources and write each project's digest."""
    from app.db import SessionLocal
    from app.modules.projects.service import daily

    async with SessionLocal() as db:
        return await daily(db)
