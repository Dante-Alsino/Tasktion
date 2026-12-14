"""expand ai providers with openai and gemini

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-14 01:58:00.000000
"""

from typing import Sequence, Union

from alembic import op

revision: str = "0002"
down_revision: Union[str, None] = "0001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint(
        op.f("ck_user_settings_ai_provider_valid"),
        "user_settings",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_user_settings_ai_provider_valid"),
        "user_settings",
        "ai_provider IN ('groq', 'openai', 'gemini', 'openrouter', 'ollama')",
    )


def downgrade() -> None:
    op.execute(
        "UPDATE user_settings SET ai_provider = 'groq' WHERE ai_provider IN ('openai', 'gemini')"
    )
    op.drop_constraint(
        op.f("ck_user_settings_ai_provider_valid"),
        "user_settings",
        type_="check",
    )
    op.create_check_constraint(
        op.f("ck_user_settings_ai_provider_valid"),
        "user_settings",
        "ai_provider IN ('groq', 'openrouter', 'ollama')",
    )
