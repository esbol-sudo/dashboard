from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI
from sqlalchemy import text
from starlette.middleware.sessions import SessionMiddleware

from app.auth.deps import current_user
from app.auth.router import router as auth_router
from app.config import settings
from app.db import engine
from app.modules.calendar.router import router as calendar_router
from app.modules.dashboard.router import router as dashboard_router
from app.modules.google.router import router as google_router
from app.modules.prep.router import router as prep_router
from app.modules.projects.router import ms_router
from app.modules.projects.router import router as projects_router
from app.modules.push.router import router as push_router
from app.modules.scripts.router import router as scripts_router
from app.modules.system.router import router as system_router
from app.tasks import task_app


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # Opens the Procrastinate connection pool so endpoints can .defer_async() tasks
    async with task_app.open_async():
        yield
    await engine.dispose()


# Caddy strips the /api prefix; uvicorn's --root-path /api (Dockerfile) keeps docs URLs correct
app = FastAPI(title="LifeOS API", lifespan=lifespan)

app.add_middleware(
    SessionMiddleware,
    secret_key=settings.secret_key,
    session_cookie="lifeos_session",
    max_age=60 * 60 * 24 * 30,
    same_site="lax",
    https_only=settings.is_prod,
)

app.include_router(auth_router)
app.include_router(system_router)
app.include_router(google_router)
app.include_router(ms_router)
# Every feature module requires the logged-in (allowlisted) user
for r in (
    dashboard_router,
    scripts_router,
    prep_router,
    calendar_router,
    push_router,
    projects_router,
):
    app.include_router(r, dependencies=[Depends(current_user)])


@app.get("/health", tags=["system"])
async def health() -> dict[str, str]:
    async with engine.connect() as conn:
        await conn.execute(text("select 1"))
    return {"status": "ok", "db": "ok"}
