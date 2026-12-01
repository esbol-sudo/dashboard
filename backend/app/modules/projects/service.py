"""Projects pipeline: pull Teams messages, import WhatsApp exports, write digests."""

import logging
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import httpx
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.models import User
from app.modules.google import client as crypto  # Fernet helpers (key from SECRET_KEY)
from app.modules.projects import graph as g
from app.modules.projects import summarize as s
from app.modules.projects import whatsapp
from app.modules.projects.models import (
    MicrosoftAccount,
    Project,
    ProjectDigest,
    ProjectMessage,
    ProjectSource,
)

log = logging.getLogger("app.projects")

TZ = ZoneInfo("America/Chicago")
DIGEST_HOUR = 4  # local: ready before a 5 AM wake-up
FIRST_SYNC = timedelta(days=2)
OVERLAP = timedelta(hours=1)  # re-read a little: edits and late deliveries
MAX_LOOKBACK = timedelta(days=14)  # a first WhatsApp export can hold years of history


def http_client() -> httpx.AsyncClient:  # replaced in tests
    return httpx.AsyncClient(timeout=30)


async def graph_for(db: AsyncSession, user_id: int, http: httpx.AsyncClient) -> g.Graph | None:
    acc = await db.get(MicrosoftAccount, user_id)
    if acc is None:
        return None

    async def store(new: str) -> None:
        acc.refresh_token_enc = crypto.encrypt(new)
        await db.commit()

    return g.Graph(crypto.decrypt(acc.refresh_token_enc), http, on_refresh=store)


async def _insert(db: AsyncSession, source_id: int, rows: list[dict]) -> int:
    new = 0
    for i in range(0, len(rows), 500):
        stmt = (
            insert(ProjectMessage)
            .values([{**r, "source_id": source_id} for r in rows[i : i + 500]])
            .on_conflict_do_nothing(index_elements=["source_id", "external_id"])
            .returning(ProjectMessage.id)
        )
        new += len((await db.scalars(stmt)).all())
    return new


async def import_whatsapp(db: AsyncSession, src: ProjectSource, data: bytes) -> tuple[int, int]:
    """(messages in the file, new ones)."""
    parsed = whatsapp.parse(whatsapp.read_export(data), tz=str(TZ))
    rows = [
        dict(external_id=p.external_id, sent_at=p.sent_at, author=p.author, text=p.text)
        for p in parsed
    ]
    new = await _insert(db, src.id, rows)
    src.last_synced_at, src.last_error = datetime.now(UTC), None
    await db.commit()
    return len(parsed), new


async def sync_source(
    db: AsyncSession, src: ProjectSource, graph: g.Graph | None, now: datetime
) -> int:
    """Pull new Teams messages for one source. Errors are stored on the source."""
    if src.kind == "whatsapp" or not src.external_id:
        return 0
    if graph is None:
        src.last_error = "Microsoft account is not connected"
        await db.commit()
        return 0
    since = (src.last_synced_at - OVERLAP) if src.last_synced_at else now - FIRST_SYNC
    try:
        if src.kind == "teams_chat":
            msgs = await graph.chat_messages(src.external_id, since)
        else:
            msgs = await graph.channel_messages(src.external_id, since)
    except g.GraphError as e:
        src.last_error = str(e)
        await db.commit()
        return 0
    new = await _insert(
        db,
        src.id,
        [
            dict(external_id=m.id, sent_at=m.sent_at, author=m.author[:300], text=m.text)
            for m in msgs
        ],
    )
    src.last_synced_at, src.last_error = now, None
    await db.commit()
    return new


async def sync_project(db: AsyncSession, project: Project, now: datetime) -> None:
    sources = list(
        await db.scalars(select(ProjectSource).where(ProjectSource.project_id == project.id))
    )
    if not any(x.kind != "whatsapp" for x in sources):
        return
    async with http_client() as http:
        graph = await graph_for(db, project.user_id, http)
        for src in sources:
            await sync_source(db, src, graph, now)


async def make_digest(
    db: AsyncSession, project: Project, now: datetime, days: int | None = None
) -> ProjectDigest:
    """Summarize what arrived since the previous digest (or the last `days` days)."""
    last = await db.scalar(
        select(ProjectDigest)
        .where(ProjectDigest.project_id == project.id, ProjectDigest.error.is_(None))
        .order_by(ProjectDigest.id.desc())
        .limit(1)
    )
    q = (
        select(ProjectMessage, ProjectSource.name)
        .join(ProjectSource)
        .where(ProjectSource.project_id == project.id, ProjectMessage.sent_at >= now - MAX_LOOKBACK)
        .order_by(ProjectMessage.sent_at, ProjectMessage.id)
    )
    if days:
        start = now - timedelta(days=days)
        q = q.where(ProjectMessage.sent_at >= start)
    else:
        start = last.period_end if last else now - timedelta(days=1)
        q = q.where(ProjectMessage.imported_at > start)
    rows = (await db.execute(q)).all()

    digest = ProjectDigest(
        project_id=project.id,
        day=now.astimezone(TZ).date(),
        period_start=start,
        period_end=now,
        message_count=len(rows),
    )
    db.add(digest)
    if rows:
        first, latest = rows[0][0].sent_at.astimezone(TZ), rows[-1][0].sent_at.astimezone(TZ)
        period = f"{first:%a %b %-d, %-I:%M %p} – {latest:%a %b %-d, %-I:%M %p} (Austin time)"
        chat, omitted = s.transcript(
            [(f"{m.sent_at.astimezone(TZ):%b %-d %H:%M}", src, m.author, m.text) for m, src in rows]
        )
        user = await db.get(User, project.user_id)
        try:
            res = await s.summarize(
                project.name,
                project.description,
                user.name if user else None,
                period,
                chat,
                omitted,
            )
            digest.summary, digest.model = res.data, res.model
        except s.SummaryError as e:
            digest.error = str(e)
    await db.commit()
    await db.refresh(digest)
    return digest


async def daily(db: AsyncSession, now: datetime | None = None) -> int:
    """Hourly tick: at 4 AM Austin time sync every project and write its digest."""
    from app.modules.push.service import once, send

    now = now or datetime.now(UTC)
    local = now.astimezone(TZ)
    if local.hour != DIGEST_HOUR:
        return 0
    made = 0
    users = list(await db.scalars(select(Project.user_id).distinct()))
    for uid in users:
        if not await once(db, f"projects:{uid}:{local.date()}"):
            continue
        projects = list(
            await db.scalars(
                select(Project).where(Project.user_id == uid).order_by(Project.position)
            )
        )
        lines = []
        for p in projects:
            try:
                await sync_project(db, p, now)
                d = await make_digest(db, p, now)
            except Exception:  # one broken project must not stop the others
                log.exception("digest for project %s failed", p.id)
                await db.rollback()
                continue
            made += 1
            if d.summary:
                lines.append(f"{p.name}: {d.summary.get('headline', '')}"[:120])
        if lines:
            await send(db, uid, "Project digests ready", "\n".join(lines[:4]), url="/projects")
    return made


async def message_counts(db: AsyncSession, source_ids: list[int]) -> dict[int, int]:
    if not source_ids:
        return {}
    rows = await db.execute(
        select(ProjectMessage.source_id, func.count())
        .where(ProjectMessage.source_id.in_(source_ids))
        .group_by(ProjectMessage.source_id)
    )
    return {sid: n for sid, n in rows}
