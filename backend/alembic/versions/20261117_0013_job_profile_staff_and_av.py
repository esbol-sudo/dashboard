"""job profile: allow Staff roles, exclude AV/media "production engineer" titles

Revision ID: 0013
Revises: 0012
Create Date: 2026-11-17
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

NEW = ["av", "audio", "broadcast", "events"]


def upgrade() -> None:
    op.execute(
        "UPDATE search_profiles SET exclude_title_words = array_remove(exclude_title_words, 'staff')"
    )
    for w in NEW:
        op.execute(
            "UPDATE search_profiles SET exclude_title_words = array_append(exclude_title_words, "
            f"'{w}') WHERE NOT ('{w}' = ANY(exclude_title_words))"
        )


def downgrade() -> None:
    for w in NEW:
        op.execute(
            f"UPDATE search_profiles SET exclude_title_words = array_remove(exclude_title_words, '{w}')"
        )
