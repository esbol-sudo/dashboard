"""Interview prep: a DevOps/SRE Q&A bank plus per-user "known / review" marks."""

from typing import Literal, cast

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.prep.bank import load_bank
from app.modules.prep.models import PrepProgress

router = APIRouter(prefix="/prep", tags=["prep"])

Mark = Literal["known", "review"]


class QuestionOut(BaseModel):
    id: str
    question: str
    answer: str
    status: Mark | None


class CategoryOut(BaseModel):
    id: str
    title: str
    questions: list[QuestionOut]


class MarkIn(BaseModel):
    question_id: str
    status: Mark | None  # null clears the mark


@router.get("", response_model=list[CategoryOut])
async def bank(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[CategoryOut]:
    rows = await db.execute(
        select(PrepProgress.question_id, PrepProgress.status).where(PrepProgress.user_id == user.id)
    )
    marks: dict[str, Mark] = {qid: cast(Mark, st) for qid, st in rows}
    return [
        CategoryOut(
            id=c.id,
            title=c.title,
            questions=[
                QuestionOut(id=q.id, question=q.question, answer=q.answer, status=marks.get(q.id))
                for q in c.questions
            ],
        )
        for c in load_bank()
    ]


@router.put("/progress", status_code=204)
async def mark(
    body: MarkIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    known_ids = {q.id for c in load_bank() for q in c.questions}
    if body.question_id not in known_ids:
        raise HTTPException(404, "Question not found")
    if body.status is None:
        await db.execute(
            delete(PrepProgress).where(
                PrepProgress.user_id == user.id, PrepProgress.question_id == body.question_id
            )
        )
    else:
        stmt = insert(PrepProgress).values(
            user_id=user.id, question_id=body.question_id, status=body.status
        )
        await db.execute(
            stmt.on_conflict_do_update(
                index_elements=["user_id", "question_id"], set_={"status": body.status}
            )
        )
    await db.commit()
    return Response(status_code=204)
