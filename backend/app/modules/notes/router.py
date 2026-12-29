"""Notes: write down ideas, links and things not to forget, pin the important ones."""

from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AfterValidator, BaseModel, Field, HttpUrl, model_validator
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.notes.models import Note

router = APIRouter(prefix="/notes", tags=["notes"])

Kind = Literal["idea", "link", "remember", "note"]
Color = Literal["blue", "orange", "aqua", "yellow", "magenta", "green", "violet", "red"]
DEFAULT_COLOR: dict[str, Color] = {
    "idea": "yellow",
    "link": "blue",
    "remember": "red",
    "note": "violet",
}


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


class NoteIn(BaseModel):
    kind: Kind = "note"
    title: Annotated[str | None, Field(max_length=300), AfterValidator(_blank_to_none)] = None
    body: Annotated[str | None, Field(max_length=20000), AfterValidator(_blank_to_none)] = None
    url: HttpUrl | None = None
    color: Color | None = None  # the kind's own color when left out
    remind_on: date | None = None
    pinned: bool = False
    done: bool = False

    @model_validator(mode="after")
    def _something(self) -> "NoteIn":
        if not (self.title or self.body or self.url):
            raise ValueError("Write something")
        return self


class NoteOut(BaseModel):
    id: int
    kind: Kind
    title: str | None
    body: str | None
    url: str | None
    color: Color
    remind_on: date | None
    pinned: bool
    done: bool
    created_at: datetime
    updated_at: datetime


def _values(body: NoteIn) -> dict[str, object]:
    v = body.model_dump()
    v["url"] = str(body.url) if body.url else None
    v["color"] = body.color or DEFAULT_COLOR[body.kind]
    return v


async def _owned(db: AsyncSession, note_id: int, user: User) -> Note:
    n = await db.get(Note, note_id)
    if n is None or n.user_id != user.id:
        raise HTTPException(404, "Not found")
    return n


@router.get("", response_model=list[NoteOut])
async def list_notes(
    q: Annotated[str | None, Query(max_length=200)] = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[Note]:
    """Pinned first, then the newest."""
    stmt = select(Note).where(Note.user_id == user.id)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(Note.title.ilike(like), Note.body.ilike(like), Note.url.ilike(like)))
    return list(
        await db.scalars(stmt.order_by(Note.pinned.desc(), Note.created_at.desc(), Note.id.desc()))
    )


@router.post("", response_model=NoteOut, status_code=201)
async def create_note(
    body: NoteIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Note:
    n = Note(user_id=user.id, **_values(body))
    db.add(n)
    await db.commit()
    await db.refresh(n)
    return n


@router.put("/{note_id}", response_model=NoteOut)
async def update_note(
    note_id: int,
    body: NoteIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> Note:
    n = await _owned(db, note_id, user)
    for k, v in _values(body).items():
        setattr(n, k, v)
    await db.commit()
    await db.refresh(n)
    return n


@router.delete("/{note_id}", status_code=204)
async def delete_note(
    note_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, note_id, user))
    await db.commit()
    return Response(status_code=204)
