"""google calendar: granted scopes and chosen calendars on the Google connection

Revision ID: 0010
Revises: 0009
Create Date: 2026-11-16
"""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("google_accounts", sa.Column("scopes", sa.Text(), nullable=True))
    op.add_column(
        "google_accounts",
        sa.Column("calendar_ids", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("google_accounts", "calendar_ids")
    op.drop_column("google_accounts", "scopes")
