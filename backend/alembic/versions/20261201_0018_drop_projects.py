"""drop Projects (WhatsApp/Teams digests): feature removed, tables were empty

Revision ID: 0018
Revises: 0017
Create Date: 2026-12-01
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0018"
down_revision: str | None = "0017"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("project_messages", "project_digests", "project_sources", "projects", "microsoft_accounts")


def upgrade() -> None:
    for t in TABLES:
        op.execute(f"DROP TABLE IF EXISTS {t}")


def downgrade() -> None:
    raise NotImplementedError("re-create from revision 0017 if the feature comes back")
