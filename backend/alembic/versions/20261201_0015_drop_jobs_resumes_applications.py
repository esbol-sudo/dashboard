"""drop job radar, resume and application tracker tables (features removed in 0014)

Irreversible: the data is gone. Restore it from a pre-2026-12-01 backup if ever needed.

Revision ID: 0015
Revises: 0014
Create Date: 2026-12-01
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0015"
down_revision: str | None = "0014"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# children first (foreign keys)
TABLES = (
    "application_events",
    "applications",
    "tailored_resumes",
    "master_resumes",
    "job_scores",
    "job_states",
    "job_digests",
    "job_fetch_runs",
    "jobs",
    "search_profiles",
)


def upgrade() -> None:
    for t in TABLES:
        op.execute(f"DROP TABLE IF EXISTS {t}")
    op.drop_column("google_accounts", "folder_id")  # Drive folder for resumes


def downgrade() -> None:
    raise NotImplementedError("0015 dropped tables with data; restore from a backup instead")
