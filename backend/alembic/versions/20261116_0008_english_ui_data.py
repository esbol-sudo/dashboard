"""english UI: translate stored system-generated texts

Only rows the app itself wrote (default board name, automatic history notes).
Job score reasons are recomputed by the next pipeline run.

Revision ID: 0008
Revises: 0007
Create Date: 2026-11-16
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

PAIRS = [
    ("boards", "name", "Задачи", "Tasks"),
    ("application_events", "note", "создано", "created"),
    ("application_events", "note", "авто: 21 день без движения", "auto: no movement for 21 days"),
]


def upgrade() -> None:
    for table, col, ru, en in PAIRS:
        op.execute(f"UPDATE {table} SET {col} = '{en}' WHERE {col} = '{ru}'")


def downgrade() -> None:
    for table, col, ru, en in PAIRS:
        op.execute(f"UPDATE {table} SET {col} = '{ru}' WHERE {col} = '{en}'")
