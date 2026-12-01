"""Scripts: recruiter messages, application answers and talk tracks for every interview stage.

Templates use {{placeholders}}; the UI asks for their values and remembers them.
"""

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.scripts.defaults import DEFAULT_SCRIPTS
from app.modules.scripts.models import Script

router = APIRouter(prefix="/scripts", tags=["scripts"])

Category = Literal[
    "recruiter",  # written messages
    "application",  # application-form answers
    "screening",  # recruiter screen call
    "hiring_manager",
    "technical",  # technical deep dive / system design / live troubleshooting
    "behavioral",
    "final",  # final round: leadership, skip-level, bar raiser, team fit
    "offer",  # offer call and negotiation
]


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
