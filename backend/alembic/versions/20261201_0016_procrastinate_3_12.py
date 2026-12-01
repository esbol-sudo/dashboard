"""procrastinate schema 3.11 -> 3.12 (lock_mode, defer_periodic_job_v3)

Runs the upstream SQL migrations shipped with the installed Procrastinate.

Revision ID: 0016
Revises: 0015
Create Date: 2026-12-01
"""
from collections.abc import Sequence
from pathlib import Path

from alembic import op
from procrastinate.schema import SchemaManager

revision: str = "0016"
down_revision: str | None = "0015"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

VERSION = "03.12.00"


def upgrade() -> None:
    # Some files build/drop indexes CONCURRENTLY: no transaction around them. Each file
    # still runs atomically (one multi-statement query = one implicit transaction).
    with op.get_context().autocommit_block():
        raw = op.get_bind().connection.driver_connection
        exists = raw.execute(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_name = 'procrastinate_jobs' AND column_name = 'lock_mode'"
        ).fetchone()
        if exists:  # database created with 3.12 already
            return
        folder = Path(SchemaManager.get_migrations_path())
        for f in sorted(folder.glob(f"{VERSION}_*.sql")):
            raw.execute(f.read_text())


def downgrade() -> None:
    raise NotImplementedError("Irreversible: procrastinate schema upgrade")
