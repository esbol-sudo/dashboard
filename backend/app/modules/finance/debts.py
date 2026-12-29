"""Debts: to whom, how much, and how much is left after the payments."""

from datetime import date
from decimal import Decimal
from typing import Annotated, cast

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import AfterValidator, BaseModel, BeforeValidator, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth.deps import current_user
from app.auth.models import User
from app.db import get_session
from app.modules.finance.models import Debt, DebtPayment
from app.modules.finance.router import Currency, Money

router = APIRouter(prefix="/finance/debts", tags=["finance"])


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


class DebtIn(BaseModel):
    title: Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=200)]
    amount: Money
    currency: Currency = "KZT"
    due_on: date | None = None
    note: Annotated[str | None, Field(max_length=5000), AfterValidator(_blank_to_none)] = None


class DebtPaymentIn(BaseModel):
    day: date
    amount: Money
    note: Annotated[str | None, Field(max_length=300), AfterValidator(_blank_to_none)] = None


class DebtPaymentOut(BaseModel):
    id: int
    day: date
    amount: float
    note: str | None


class DebtOut(BaseModel):
    id: int
    title: str
    amount: float
    currency: Currency
    due_on: date | None
    note: str | None
    paid: float
    left: float
    payments: list[DebtPaymentOut]  # latest first


async def _owned(db: AsyncSession, debt_id: int, user: User) -> Debt:
    d = await db.get(Debt, debt_id)
    if d is None or d.user_id != user.id:
        raise HTTPException(404, "Not found")
    return d


async def _payments(db: AsyncSession, debt_id: int) -> list[DebtPayment]:
    return list(
        await db.scalars(
            select(DebtPayment)
            .where(DebtPayment.debt_id == debt_id)
            .order_by(DebtPayment.day.desc(), DebtPayment.id.desc())
        )
    )


async def _out(db: AsyncSession, d: Debt) -> DebtOut:
    payments = await _payments(db, d.id)
    paid = sum((p.amount for p in payments), Decimal(0))
    return DebtOut(
        id=d.id,
        title=d.title,
        amount=float(d.amount),
        currency=cast(Currency, d.currency),
        due_on=d.due_on,
        note=d.note,
        paid=float(paid),
        left=float(max(d.amount - paid, Decimal(0))),
        payments=[DebtPaymentOut.model_validate(p, from_attributes=True) for p in payments],
    )


@router.get("", response_model=list[DebtOut])
async def list_debts(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[DebtOut]:
    """Open debts first (the soonest due first), paid off ones last."""
    debts = await db.scalars(select(Debt).where(Debt.user_id == user.id).order_by(Debt.id))
    out = [await _out(db, d) for d in debts]
    return sorted(out, key=lambda d: (d.left <= 0, d.due_on or date.max, d.id))


@router.post("", response_model=DebtOut, status_code=201)
async def create_debt(
    body: DebtIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> DebtOut:
    d = Debt(user_id=user.id, **body.model_dump())
    db.add(d)
    await db.commit()
    return await _out(db, d)


@router.put("/{debt_id}", response_model=DebtOut)
async def update_debt(
    debt_id: int,
    body: DebtIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> DebtOut:
    d = await _owned(db, debt_id, user)
    for k, v in body.model_dump().items():
        setattr(d, k, v)
    await db.commit()
    return await _out(db, d)


@router.delete("/{debt_id}", status_code=204)
async def delete_debt(
    debt_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _owned(db, debt_id, user))
    await db.commit()
    return Response(status_code=204)


@router.post("/{debt_id}/payments", response_model=DebtOut, status_code=201)
async def add_payment(
    debt_id: int,
    body: DebtPaymentIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> DebtOut:
    d = await _owned(db, debt_id, user)
    paid = sum((p.amount for p in await _payments(db, d.id)), Decimal(0))
    if paid + body.amount > d.amount:
        raise HTTPException(422, "That is more than is left to pay")
    db.add(DebtPayment(debt_id=d.id, **body.model_dump()))
    await db.commit()
    return await _out(db, d)


@router.delete("/{debt_id}/payments/{payment_id}", response_model=DebtOut)
async def delete_payment(
    debt_id: int,
    payment_id: int,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> DebtOut:
    d = await _owned(db, debt_id, user)
    p = await db.get(DebtPayment, payment_id)
    if p is None or p.debt_id != d.id:
        raise HTTPException(404, "Not found")
    await db.delete(p)
    await db.commit()
    return await _out(db, d)
