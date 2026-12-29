"""Finance: income, expenses and the list of things to buy."""

from datetime import date
from decimal import Decimal

from sqlalchemy import Date, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base, TimestampMixin


class FinanceSettings(Base):
    __tablename__ = "finance_settings"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    currency: Mapped[str] = mapped_column(String(3))  # one currency for everything


class Transaction(TimestampMixin, Base):
    __tablename__ = "finance_transactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # expense | income
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))  # always positive
    day: Mapped[date] = mapped_column(Date, index=True)
    category: Mapped[str] = mapped_column(String(60))
    note: Mapped[str | None] = mapped_column(Text)


class WishItem(TimestampMixin, Base):
    """Something to buy. Buying it records an expense and links it here."""

    __tablename__ = "finance_wishes"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(300))
    price: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))  # expected price
    url: Mapped[str | None] = mapped_column(String(1000))
    note: Mapped[str | None] = mapped_column(Text)
    transaction_id: Mapped[int | None] = mapped_column(
        # deleting the expense puts the item back on the list
        ForeignKey("finance_transactions.id", ondelete="SET NULL"),
        unique=True,
    )


class SavingsAccount(TimestampMixin, Base):
    """A deposit or any other pot of savings. Its balance is the sum of its entries."""

    __tablename__ = "finance_savings"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))
    bank: Mapped[str | None] = mapped_column(String(100))
    currency: Mapped[str] = mapped_column(String(3), server_default="USD")  # its own, not converted
    rate: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))  # % a year
    target: Mapped[Decimal | None] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(Text)


class SavingsEntry(TimestampMixin, Base):
    """Money put in (positive) or taken out (negative), interest included."""

    __tablename__ = "finance_savings_entries"

    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(
        ForeignKey("finance_savings.id", ondelete="CASCADE"), index=True
    )
    day: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(String(300))


class Debt(TimestampMixin, Base):
    """Money owed to someone. What is left is the amount minus the payments."""

    __tablename__ = "finance_debts"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(200))  # to whom / what for
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    currency: Mapped[str] = mapped_column(String(3))
    due_on: Mapped[date | None] = mapped_column(Date)
    note: Mapped[str | None] = mapped_column(Text)


class DebtPayment(TimestampMixin, Base):
    __tablename__ = "finance_debt_payments"

    id: Mapped[int] = mapped_column(primary_key=True)
    debt_id: Mapped[int] = mapped_column(
        ForeignKey("finance_debts.id", ondelete="CASCADE"), index=True
    )
    day: Mapped[date] = mapped_column(Date)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2))
    note: Mapped[str | None] = mapped_column(String(300))
