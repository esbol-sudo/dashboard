"""LifeOS calendar events, synced with Google

Revision ID: 0020
Revises: 0019
Create Date: 2026-12-09 20:00:00
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0020"
down_revision: str | None = "0019"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "calendar_events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("location", sa.String(length=1000), nullable=True),
        sa.Column("all_day", sa.Boolean(), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("start_date", sa.Date(), nullable=True),
        sa.Column("end_date", sa.Date(), nullable=True),
        sa.Column("color", sa.String(length=20), nullable=True),
        sa.Column("google_calendar_id", sa.String(length=300), nullable=True),
        sa.Column("google_event_id", sa.String(length=300), nullable=True),
        sa.Column("html_link", sa.String(length=1000), nullable=True),
        sa.Column("meet_url", sa.String(length=1000), nullable=True),
        sa.Column("editable", sa.Boolean(), nullable=False),
        sa.Column("dirty", sa.Boolean(), nullable=False),
        sa.Column("deleted", sa.Boolean(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_calendar_events_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_calendar_events")),
        sa.UniqueConstraint(
            "user_id",
            "google_calendar_id",
            "google_event_id",
            name=op.f("uq_calendar_events_user_id"),
        ),
    )
    op.create_index(
        "ix_calendar_events_user_start_at", "calendar_events", ["user_id", "start_at"]
    )
    op.create_index(
        "ix_calendar_events_user_start_date", "calendar_events", ["user_id", "start_date"]
    )
    op.add_column(
        "google_accounts",
        sa.Column("calendars_cache", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "google_accounts", sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.add_column("google_accounts", sa.Column("sync_error", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("google_accounts", "sync_error")
    op.drop_column("google_accounts", "last_synced_at")
    op.drop_column("google_accounts", "calendars_cache")
    op.drop_index("ix_calendar_events_user_start_date", table_name="calendar_events")
    op.drop_index("ix_calendar_events_user_start_at", table_name="calendar_events")
    op.drop_table("calendar_events")
