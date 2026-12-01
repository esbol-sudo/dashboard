"""Projects API: projects, chat sources, WhatsApp uploads, digests; Microsoft (Teams) login."""

from datetime import UTC, date, datetime
from typing import Any, Literal

from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.config import settings
from app.db import get_session
from app.modules.google import client as crypto
from app.modules.projects import graph as g
from app.modules.projects import service
from app.modules.projects.models import (
    MicrosoftAccount,
    Project,
    ProjectDigest,
    ProjectSource,
)
from app.modules.projects.whatsapp import WhatsAppError

router = APIRouter(prefix="/projects", tags=["projects"])
ms_router = APIRouter(prefix="/microsoft", tags=["microsoft"])

MAX_UPLOAD = 25 * 1024 * 1024
SourceKind = Literal["whatsapp", "teams_chat", "teams_channel"]


class ProjectIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)


class SourceIn(BaseModel):
    kind: SourceKind
    name: str = Field(min_length=1, max_length=300)
    external_id: str | None = Field(default=None, max_length=500)


class SourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: SourceKind
    name: str
    external_id: str | None
    last_synced_at: datetime | None
    last_error: str | None
    messages: int = 0


class DigestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    day: date
    period_start: datetime
    period_end: datetime
    message_count: int
    summary: dict[str, Any] | None
    model: str | None
    error: str | None
    created_at: datetime


class ProjectOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str | None
    position: int
    sources: list[SourceOut] = []
    latest: DigestOut | None = None


class ProjectDetail(ProjectOut):
    digests: list[DigestOut] = []


class ImportOut(BaseModel):
    total: int
    new: int


async def _owned(db: AsyncSession, project_id: int, user: User) -> Project:
    p = await db.get(Project, project_id)
    if p is None or p.user_id != user.id:
        raise HTTPException(404, "Project not found")
    return p


async def _source(db: AsyncSession, source_id: int, user: User) -> ProjectSource:
    src = await db.get(ProjectSource, source_id)
    if src is None:
        raise HTTPException(404, "Source not found")
    await _owned(db, src.project_id, user)
    return src


async def _out(db: AsyncSession, p: Project, history: int = 0) -> ProjectOut | ProjectDetail:
    sources = list(
        await db.scalars(
            select(ProjectSource).where(ProjectSource.project_id == p.id).order_by(ProjectSource.id)
        )
    )
    counts = await service.message_counts(db, [x.id for x in sources])
    digests = list(
        await db.scalars(
            select(ProjectDigest)
            .where(ProjectDigest.project_id == p.id)
            .order_by(ProjectDigest.id.desc())
            .limit(max(history, 1))
        )
    )
    out = ProjectOut(
        id=p.id,
        name=p.name,
        description=p.description,
        position=p.position,
        sources=[
            SourceOut.model_validate(x).model_copy(update={"messages": counts.get(x.id, 0)})
            for x in sources
        ],
        latest=DigestOut.model_validate(digests[0]) if digests else None,
    )
    if history:
        return ProjectDetail(
            **out.model_dump(), digests=[DigestOut.model_validate(d) for d in digests]
        )
    return out


# ------------------------------------------------------------------ projects


@router.get("", response_model=list[ProjectOut])
async def list_projects(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[ProjectOut | ProjectDetail]:
    rows = await db.scalars(
        select(Project).where(Project.user_id == user.id).order_by(Project.position, Project.id)
    )
    return [await _out(db, p) for p in rows]


@router.post("", response_model=ProjectOut, status_code=201)
async def create_project(
    body: ProjectIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> ProjectOut | ProjectDetail:
    pos = await db.scalar(
        select(func.coalesce(func.max(Project.position), -1) + 1).where(Project.user_id == user.id)
    )
    p = Project(user_id=user.id, position=pos, **body.model_dump())
    db.add(p)
    await db.commit()
    await db.refresh(p)
    return await _out(db, p)


@router.get("/{project_id}", response_model=ProjectDetail)
async def get_project(
    project_id: int,
    history: int = Query(14, ge=1, le=60),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ProjectOut | ProjectDetail:
    return await _out(db, await _owned(db, project_id, user), history=history)


@router.patch("/{project_id}", response_model=ProjectOut)
async def update_project(
    project_id: int,
    body: ProjectIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ProjectOut | ProjectDetail:
    p = await _owned(db, project_id, user)
    p.name, p.description = body.name, body.description
    await db.commit()
    return await _out(db, p)


@router.delete("/{project_id}", status_code=204)
async def delete_project(
    project_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, project_id, user))
    await db.commit()
    return Response(status_code=204)


# ------------------------------------------------------------------ sources


@router.post("/{project_id}/sources", response_model=SourceOut, status_code=201)
async def add_source(
    project_id: int,
    body: SourceIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ProjectSource:
    await _owned(db, project_id, user)
    if body.kind != "whatsapp" and not body.external_id:
        raise HTTPException(400, "Pick a Teams chat or channel")
    src = ProjectSource(project_id=project_id, **body.model_dump())
    db.add(src)
    await db.commit()
    await db.refresh(src)
    return src


@router.delete("/sources/{source_id}", status_code=204)
async def delete_source(
    source_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _source(db, source_id, user))
    await db.commit()
    return Response(status_code=204)


@router.post("/sources/{source_id}/whatsapp", response_model=ImportOut)
async def upload_whatsapp(
    source_id: int,
    request: Request,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ImportOut:
    """Body: the raw .txt or .zip from WhatsApp "Export chat"."""
    src = await _source(db, source_id, user)
    if src.kind != "whatsapp":
        raise HTTPException(400, "Not a WhatsApp source")
    data = await request.body()
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "File is larger than 25 MB: export without media")
    try:
        total, new = await service.import_whatsapp(db, src, data)
    except WhatsAppError as e:
        raise HTTPException(400, str(e)) from e
    return ImportOut(total=total, new=new)


# ------------------------------------------------------------------ digests


@router.post("/{project_id}/digest", response_model=DigestOut)
async def run_digest(
    project_id: int,
    days: int | None = Query(None, ge=1, le=14),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> ProjectDigest:
    """Sync Teams now and summarize what's new (or the last `days` days)."""
    p = await _owned(db, project_id, user)
    now = datetime.now(UTC)
    await service.sync_project(db, p, now)
    return await service.make_digest(db, p, now, days=days)


@router.delete("/digests/{digest_id}", status_code=204)
async def delete_digest(
    digest_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    d = await db.get(ProjectDigest, digest_id)
    if d is None:
        raise HTTPException(404, "Digest not found")
    await _owned(db, d.project_id, user)
    await db.delete(d)
    await db.commit()
    return Response(status_code=204)


# ------------------------------------------------------------------ Microsoft (Teams)

oauth = OAuth()
oauth.register(
    name="microsoft",
    client_id=settings.ms_client_id,
    client_secret=settings.ms_client_secret,
    authorize_url=f"{g.authority()}/authorize",
    access_token_url=f"{g.authority()}/token",
)


class MicrosoftStatus(BaseModel):
    configured: bool
    connected: bool
    email: str | None = None
    name: str | None = None
    channels: bool = False  # channel permissions granted


class Conversation(BaseModel):
    id: str
    name: str
    type: str | None = None


@ms_router.get("/status", response_model=MicrosoftStatus)
async def ms_status(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> MicrosoftStatus:
    acc = await db.get(MicrosoftAccount, user.id)
    return MicrosoftStatus(
        configured=bool(settings.ms_client_id and settings.ms_client_secret),
        connected=acc is not None,
        email=acc.email if acc else None,
        name=acc.display_name if acc else None,
        channels=g.has_channels(acc.scopes) if acc else False,
    )


@ms_router.get("/connect")
async def ms_connect(request: Request, channels: bool = False, _: User = Depends(current_user)):
    if not settings.ms_client_id:
        raise HTTPException(500, "MS_CLIENT_ID is not set in .env")
    scopes = [*g.CHAT_SCOPES, *(g.CHANNEL_SCOPES if channels else ())]
    return await oauth.microsoft.authorize_redirect(
        request,
        f"{settings.public_url.rstrip('/')}/api/microsoft/callback",
        scope=" ".join(scopes),
        prompt="select_account",
    )


@ms_router.get("/callback")
async def ms_callback(
    request: Request, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
):
    if request.query_params.get("error"):
        desc = request.query_params.get("error_description", "")
        raise HTTPException(400, f"Microsoft sign-in failed: {desc[:300]}")
    try:
        token = await oauth.microsoft.authorize_access_token(request)
    except OAuthError as e:
        raise HTTPException(400, f"OAuth error: {e.error}: {e.description}") from e
    refresh = token.get("refresh_token")
    if not refresh:
        raise HTTPException(400, "Microsoft returned no refresh token (offline_access missing)")
    async with service.http_client() as http:
        try:
            me = await g.Graph(refresh, http).me()
        except g.GraphError as e:
            raise HTTPException(400, str(e)) from e
    acc = await db.get(MicrosoftAccount, user.id) or MicrosoftAccount(user_id=user.id)
    acc.email = me.get("mail") or me.get("userPrincipalName")
    acc.display_name = me.get("displayName")
    acc.refresh_token_enc = crypto.encrypt(refresh)
    acc.scopes = token.get("scope", "")
    db.add(acc)
    await db.commit()
    return RedirectResponse("/projects?microsoft=connected")


@ms_router.post("/disconnect", status_code=204)
async def ms_disconnect(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    acc = await db.get(MicrosoftAccount, user.id)
    if acc:
        await db.delete(acc)
        await db.commit()
    return Response(status_code=204)


@ms_router.get("/conversations", response_model=list[Conversation])
async def conversations(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[dict]:
    """Teams chats (and channels, when permitted) to pick a project source from."""
    async with service.http_client() as http:
        graph = await service.graph_for(db, user.id, http)
        if graph is None:
            raise HTTPException(409, "Connect your Microsoft account first")
        acc = await db.get(MicrosoftAccount, user.id)
        try:
            out = await graph.chats()
            if acc and g.has_channels(acc.scopes):
                out += await graph.channels()
        except g.GraphError as e:
            raise HTTPException(502, str(e)) from e
    return out
