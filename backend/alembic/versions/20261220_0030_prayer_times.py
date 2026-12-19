"""prayer times, and the dhikr goal of each day

Revision ID: 0030
Revises: 0029
Create Date: 2026-12-20 02:20:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision: str = '0030'
down_revision: str | None = '0029'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('prayer_places',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('title', sa.String(length=200), nullable=False),
    sa.Column('region', sa.String(length=200), nullable=True),
    sa.Column('lat', sa.String(length=20), nullable=False),
    sa.Column('lng', sa.String(length=20), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_prayer_places_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', name=op.f('pk_prayer_places'))
    )
    op.create_table('prayer_years',
    sa.Column('lat', sa.String(length=20), nullable=False),
    sa.Column('lng', sa.String(length=20), nullable=False),
    sa.Column('year', sa.Integer(), nullable=False),
    sa.Column('days', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('fetched_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('lat', 'lng', 'year', name=op.f('pk_prayer_years'))
    )
    op.add_column('dhikr_counts', sa.Column('target', sa.Integer(), nullable=True))
    op.execute('UPDATE dhikr_counts c SET target = d.target FROM dhikrs d WHERE d.id = c.dhikr_id')
    op.alter_column('dhikr_counts', 'target', nullable=False)


def downgrade() -> None:
    op.drop_column('dhikr_counts', 'target')
    op.drop_table('prayer_years')
    op.drop_table('prayer_places')
