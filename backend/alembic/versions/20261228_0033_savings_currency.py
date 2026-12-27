"""savings: each deposit has its own currency, dollars by default

Revision ID: 0033
Revises: 0032
Create Date: 2026-12-28 02:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = '0033'
down_revision: str | None = '0032'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('finance_savings', sa.Column('currency', sa.String(length=3), server_default='USD', nullable=False))


def downgrade() -> None:
    op.drop_column('finance_savings', 'currency')
