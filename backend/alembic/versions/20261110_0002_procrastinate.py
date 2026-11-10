"""procrastinate task-queue schema

Applies the full schema shipped with the installed Procrastinate version.
When upgrading Procrastinate later, add a new revision that runs the SQL files
from procrastinate's migrations folder (SchemaManager.get_migrations_path()).

Revision ID: 0002
Revises: 0001
Create Date: 2026-11-10
"""
from collections.abc import Sequence

from alembic import op
from procrastinate.schema import SchemaManager

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Run on the raw psycopg connection with no params, so neither SQLAlchemy (":name")
    # nor psycopg ("%") tries to parse placeholders in the multi-statement schema SQL.
    raw = op.get_bind().connection.driver_connection
    raw.execute(SchemaManager.get_schema())


def downgrade() -> None:
    raise NotImplementedError("Irreversible: drop the procrastinate_* objects manually if needed")
