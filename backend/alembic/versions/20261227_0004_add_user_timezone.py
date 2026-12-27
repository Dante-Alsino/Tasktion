"""add timezone column to user_settings for accurate daily streak and activity logs

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-27 17:20:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user_settings",
        sa.Column(
            "timezone",
            sa.String(length=64),
            nullable=False,
            server_default="America/Sao_Paulo",
        ),
    )


def downgrade() -> None:
    op.drop_column("user_settings", "timezone")
