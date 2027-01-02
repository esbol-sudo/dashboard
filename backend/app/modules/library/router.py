"""Library: what was read and watched, with a review and what it gave."""

from datetime import date, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AfterValidator, BaseModel, Field, HttpUrl
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.library.models import LibraryItem

router = APIRouter(prefix="/library", tags=["library"])

Kind = Literal["book", "film", "series", "video", "link"]
Status = Literal["want", "doing", "done"]


def _strip(v: str) -> str:
    return v.strip()


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


Opt = AfterValidator(_blank_to_none)


class LibraryIn(BaseModel):
    kind: Kind = "book"
    status: Status = "done"
    title: Annotated[str, AfterValidator(_strip), Field(min_length=1, max_length=300)]
    creator: Annotated[str | None, Field(max_length=200), Opt] = None
    url: HttpUrl | None = None
    rating: Annotated[int | None, Field(ge=1, le=5)] = None
    review: Annotated[str | None, Field(max_length=50000), Opt] = None
    takeaways: Annotated[str | None, Field(max_length=50000), Opt] = None
    finished_on: date | None = None


class LibraryOut(BaseModel):
    id: int
    kind: Kind
    status: Status
    title: str
    creator: str | None
    url: str | None
    rating: int | None
    review: str | None
    takeaways: str | None
    finished_on: date | None
    created_at: datetime
    updated_at: datetime


def _values(body: LibraryIn) -> dict[str, object]:
    v = body.model_dump()
    v["url"] = str(body.url) if body.url else None
    return v


async def _owned(db: AsyncSession, item_id: int, user: User) -> LibraryItem:
    it = await db.get(LibraryItem, item_id)
    if it is None or it.user_id != user.id:
        raise HTTPException(404, "Not found")
    return it


@router.get("", response_model=list[LibraryOut])
async def list_items(
    kind: Kind | None = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> list[LibraryItem]:
    """The latest finished first; the ones not finished yet by when they were added."""
    stmt = select(LibraryItem).where(LibraryItem.user_id == user.id)
    if kind:
        stmt = stmt.where(LibraryItem.kind == kind)
    if q and q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                LibraryItem.title.ilike(like),
                LibraryItem.creator.ilike(like),
                LibraryItem.review.ilike(like),
                LibraryItem.takeaways.ilike(like),
                LibraryItem.url.ilike(like),
            )
        )
    order = (
        LibraryItem.finished_on.desc().nulls_last(),
        LibraryItem.created_at.desc(),
        LibraryItem.id.desc(),
    )
    return list(await db.scalars(stmt.order_by(*order)))


@router.post("", response_model=LibraryOut, status_code=201)
async def create_item(
    body: LibraryIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> LibraryItem:
    it = LibraryItem(user_id=user.id, **_values(body))
    db.add(it)
    await db.commit()
    await db.refresh(it)
    return it


@router.put("/{item_id}", response_model=LibraryOut)
async def update_item(
    item_id: int,
    body: LibraryIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> LibraryItem:
    it = await _owned(db, item_id, user)
    for k, v in _values(body).items():
        setattr(it, k, v)
    await db.commit()
    await db.refresh(it)
    return it


@router.delete("/{item_id}", status_code=204)
async def delete_item(
    item_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, item_id, user))
    await db.commit()
    return Response(status_code=204)
