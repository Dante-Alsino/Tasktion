"""add awarded_xp column to subtasks for symmetric focus bonus reversal

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-27 00:58:00.000000
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("subtasks", sa.Column("awarded_xp", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_subtasks_awarded_xp_non_negative"),
        "subtasks",
        "awarded_xp IS NULL OR awarded_xp >= 0",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_subtasks_awarded_xp_non_negative"),
        "subtasks",
        type_="check",
    )
    op.drop_column("subtasks", "awarded_xp")
