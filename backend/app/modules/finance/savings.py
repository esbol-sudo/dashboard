"""Savings: deposits and other pots, how much is in each and how it grew."""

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
from app.modules.finance.models import SavingsAccount, SavingsEntry
from app.modules.finance.router import Currency, Money

router = APIRouter(prefix="/finance/savings", tags=["finance"])


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


def _blank_to_none(v: str | None) -> str | None:
    return v.strip() or None if v else None


Short = Annotated[str | None, Field(max_length=100), AfterValidator(_blank_to_none)]
Signed = Annotated[Decimal, Field(max_digits=14, decimal_places=2)]


class SavingsIn(BaseModel):
    title: Annotated[str, BeforeValidator(_strip), Field(min_length=1, max_length=200)]
    bank: Short = None
    currency: Currency = "USD"
    rate: Annotated[Decimal | None, Field(ge=0, le=100, max_digits=5, decimal_places=2)] = None
    target: Money | None = None
    note: Annotated[str | None, Field(max_length=5000), AfterValidator(_blank_to_none)] = None


class NewSavingsIn(SavingsIn):
    balance: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)] = Decimal(0)
    day: date  # when that balance was there


class SavingsEntryIn(BaseModel):
    day: date
    amount: Signed  # negative: taken out
    note: Annotated[str | None, Field(max_length=300), AfterValidator(_blank_to_none)] = None


class SavingsBalanceIn(BaseModel):
    """What is in the account now; the difference is recorded as interest or a correction."""

    balance: Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]
    day: date


class SavingsEntryOut(BaseModel):
    id: int
    day: date
    amount: float
    note: str | None


class SavingsOut(BaseModel):
    id: int
    title: str
    bank: str | None
    currency: Currency
    rate: float | None
    target: float | None
    note: str | None
    balance: float
    entries: list[SavingsEntryOut]  # latest first


async def _account(db: AsyncSession, account_id: int, user: User) -> SavingsAccount:
    a = await db.get(SavingsAccount, account_id)
    if a is None or a.user_id != user.id:
        raise HTTPException(404, "Not found")
    return a


async def _out(db: AsyncSession, a: SavingsAccount) -> SavingsOut:
    entries = list(
        await db.scalars(
            select(SavingsEntry)
            .where(SavingsEntry.account_id == a.id)
            .order_by(SavingsEntry.day.desc(), SavingsEntry.id.desc())
        )
    )
    return SavingsOut(
        id=a.id,
        title=a.title,
        bank=a.bank,
        currency=cast(Currency, a.currency),
        rate=float(a.rate) if a.rate is not None else None,
        target=float(a.target) if a.target is not None else None,
        note=a.note,
        balance=float(sum((e.amount for e in entries), Decimal(0))),
        entries=[SavingsEntryOut.model_validate(e, from_attributes=True) for e in entries],
    )


async def _balance(db: AsyncSession, account_id: int) -> Decimal:
    rows = await db.scalars(
        select(SavingsEntry.amount).where(SavingsEntry.account_id == account_id)
    )
    return sum(rows, Decimal(0))


@router.get("", response_model=list[SavingsOut])
async def list_savings(
    user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> list[SavingsOut]:
    accounts = await db.scalars(
        select(SavingsAccount).where(SavingsAccount.user_id == user.id).order_by(SavingsAccount.id)
    )
    return [await _out(db, a) for a in accounts]


@router.post("", response_model=SavingsOut, status_code=201)
async def create_account(
    body: NewSavingsIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> SavingsOut:
    a = SavingsAccount(user_id=user.id, **body.model_dump(exclude={"balance", "day"}))
    db.add(a)
    await db.flush()
    if body.balance:
        db.add(SavingsEntry(account_id=a.id, day=body.day, amount=body.balance, note=None))
    await db.commit()
    return await _out(db, a)


@router.put("/{account_id}", response_model=SavingsOut)
async def update_account(
    account_id: int,
    body: SavingsIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SavingsOut:
    a = await _account(db, account_id, user)
    for k, v in body.model_dump().items():
        setattr(a, k, v)
    await db.commit()
    return await _out(db, a)


@router.delete("/{account_id}", status_code=204)
async def delete_account(
    account_id: int, user: User = Depends(current_user), db: AsyncSession = Depends(get_session)
) -> Response:
    await db.delete(await _account(db, account_id, user))
    await db.commit()
    return Response(status_code=204)


@router.post("/{account_id}/entries", response_model=SavingsOut, status_code=201)
async def add_entry(
    account_id: int,
    body: SavingsEntryIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SavingsOut:
    a = await _account(db, account_id, user)
    if not body.amount:
        raise HTTPException(422, "The amount can't be zero")
    if body.amount < 0 and await _balance(db, a.id) + body.amount < 0:
        raise HTTPException(422, "There isn't that much in the account")
    db.add(SavingsEntry(account_id=a.id, **body.model_dump()))
    await db.commit()
    return await _out(db, a)


@router.put("/{account_id}/balance", response_model=SavingsOut)
async def set_balance(
    account_id: int,
    body: SavingsBalanceIn,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SavingsOut:
    a = await _account(db, account_id, user)
    diff = body.balance - await _balance(db, a.id)
    if diff:
        db.add(SavingsEntry(account_id=a.id, day=body.day, amount=diff, note="balance"))
        await db.commit()
    return await _out(db, a)


@router.delete("/{account_id}/entries/{entry_id}", response_model=SavingsOut)
async def delete_entry(
    account_id: int,
    entry_id: int,
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_session),
) -> SavingsOut:
    a = await _account(db, account_id, user)
    e = await db.get(SavingsEntry, entry_id)
    if e is None or e.account_id != a.id:
        raise HTTPException(404, "Not found")
    await db.delete(e)
    await db.commit()
    return await _out(db, a)
