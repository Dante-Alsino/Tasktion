"""initial schema

Revision ID: 0001
Revises: 
Create Date: 2026-12-09 12:39:31.245884
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = '0001'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


LEGACY_TABLES = ("users", "tasks", "subtasks")


def _abort_if_legacy_schema() -> None:
    """Falha com uma mensagem clara se o banco contiver o schema anterior ao Alembic.

    O schema legado (ids inteiros/strings, usuário único, sem autenticação) é incompatível
    com o atual e não é migrado automaticamente.
    """
    inspector = sa.inspect(op.get_bind())
    found = [table for table in LEGACY_TABLES if inspector.has_table(table)]
    if found:
        raise RuntimeError(
            f"Schema legado detectado (tabelas existentes: {', '.join(found)}). "
            "Este banco foi criado antes da adoção do Alembic e é incompatível com o schema atual. "
            "Faça backup se necessário e recrie o banco: `docker compose down -v` "
            "seguido de `docker compose up --build`."
        )


def upgrade() -> None:
    _abort_if_legacy_schema()
    op.create_table('users',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('email', sa.String(length=320), nullable=False),
    sa.Column('password_hash', sa.String(length=255), nullable=False),
    sa.Column('total_xp', sa.Integer(), server_default='0', nullable=False),
    sa.Column('streak', sa.Integer(), server_default='0', nullable=False),
    sa.Column('record_streak', sa.Integer(), server_default='0', nullable=False),
    sa.Column('last_activity_date', sa.Date(), nullable=True),
    sa.Column('task_seq_counter', sa.Integer(), server_default='0', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('record_streak >= 0', name=op.f('ck_users_record_streak_non_negative')),
    sa.CheckConstraint('streak >= 0', name=op.f('ck_users_streak_non_negative')),
    sa.CheckConstraint('task_seq_counter >= 0', name=op.f('ck_users_task_seq_counter_non_negative')),
    sa.CheckConstraint('total_xp >= 0', name=op.f('ck_users_total_xp_non_negative')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_users')),
    sa.UniqueConstraint('email', name=op.f('uq_users_email'))
    )
    op.create_table('daily_activity_logs',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('activity_date', sa.Date(), nullable=False),
    sa.Column('xp_earned', sa.Integer(), server_default='0', nullable=False),
    sa.Column('subtasks_completed', sa.Integer(), server_default='0', nullable=False),
    sa.Column('tasks_completed', sa.Integer(), server_default='0', nullable=False),
    sa.Column('focus_sessions', sa.Integer(), server_default='0', nullable=False),
    sa.CheckConstraint('focus_sessions >= 0', name=op.f('ck_daily_activity_logs_focus_sessions_non_negative')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_daily_activity_logs_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_daily_activity_logs')),
    sa.UniqueConstraint('user_id', 'activity_date', name=op.f('uq_daily_activity_logs_user_id_activity_date'))
    )
    op.create_table('tasks',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('display_code', sa.String(length=20), nullable=False),
    sa.Column('title', sa.String(length=300), nullable=False),
    sa.Column('description', sa.Text(), nullable=True),
    sa.Column('difficulty', sa.String(length=20), server_default='Médio', nullable=False),
    sa.Column('status', sa.String(length=20), server_default='A Fazer', nullable=False),
    sa.Column('position', sa.Integer(), server_default='0', nullable=False),
    sa.Column('due_date', sa.DateTime(timezone=True), nullable=True),
    sa.Column('tags', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("difficulty IN ('Fácil', 'Médio', 'Demorado')", name=op.f('ck_tasks_difficulty_valid')),
    sa.CheckConstraint("status IN ('A Fazer', 'Em Andamento', 'Concluído')", name=op.f('ck_tasks_status_valid')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_tasks_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_tasks')),
    sa.UniqueConstraint('user_id', 'display_code', name=op.f('uq_tasks_user_id_display_code'))
    )
    op.create_index('ix_tasks_user_due_date', 'tasks', ['user_id', 'due_date'], unique=False)
    op.create_index('ix_tasks_user_status_position', 'tasks', ['user_id', 'status', 'position'], unique=False)
    op.create_table('user_badges',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('badge_code', sa.String(length=50), nullable=False),
    sa.Column('unlocked_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_badges_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_user_badges')),
    sa.UniqueConstraint('user_id', 'badge_code', name=op.f('uq_user_badges_user_id_badge_code'))
    )
    op.create_table('user_settings',
    sa.Column('user_id', sa.Uuid(), nullable=False),
    sa.Column('ai_provider', sa.String(length=20), server_default='groq', nullable=False),
    sa.Column('ai_model', sa.String(length=120), server_default='openai/gpt-oss-20b', nullable=False),
    sa.Column('ai_style', sa.String(length=20), server_default='balanced', nullable=False),
    sa.Column('custom_api_key', sa.String(length=512), nullable=True),
    sa.Column('daily_xp_goal', sa.Integer(), server_default='100', nullable=False),
    sa.Column('daily_tasks_goal', sa.Integer(), server_default='3', nullable=False),
    sa.Column('pomodoro_minutes', sa.Integer(), server_default='25', nullable=False),
    sa.Column('theme', sa.String(length=10), server_default='dark', nullable=False),
    sa.CheckConstraint("ai_provider IN ('groq', 'openrouter', 'ollama')", name=op.f('ck_user_settings_ai_provider_valid')),
    sa.CheckConstraint("ai_style IN ('micro', 'balanced', 'technical')", name=op.f('ck_user_settings_ai_style_valid')),
    sa.CheckConstraint("theme IN ('dark', 'light')", name=op.f('ck_user_settings_theme_valid')),
    sa.CheckConstraint('daily_tasks_goal > 0', name=op.f('ck_user_settings_daily_tasks_goal_positive')),
    sa.CheckConstraint('daily_xp_goal > 0', name=op.f('ck_user_settings_daily_xp_goal_positive')),
    sa.CheckConstraint('pomodoro_minutes BETWEEN 1 AND 180', name=op.f('ck_user_settings_pomodoro_minutes_range')),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_settings_user_id_users'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', name=op.f('pk_user_settings'))
    )
    op.create_table('subtasks',
    sa.Column('id', sa.Uuid(), server_default=sa.text('gen_random_uuid()'), nullable=False),
    sa.Column('task_id', sa.Uuid(), nullable=False),
    sa.Column('text', sa.String(length=500), nullable=False),
    sa.Column('xp_reward', sa.Integer(), server_default='10', nullable=False),
    sa.Column('estimated_minutes', sa.Integer(), nullable=True),
    sa.Column('completed', sa.Boolean(), server_default=sa.text('false'), nullable=False),
    sa.Column('position', sa.Integer(), server_default='0', nullable=False),
    sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint('estimated_minutes IS NULL OR estimated_minutes > 0', name=op.f('ck_subtasks_estimated_minutes_positive')),
    sa.CheckConstraint('xp_reward >= 0', name=op.f('ck_subtasks_xp_reward_non_negative')),
    sa.ForeignKeyConstraint(['task_id'], ['tasks.id'], name=op.f('fk_subtasks_task_id_tasks'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_subtasks'))
    )
    op.create_index('ix_subtasks_task_position', 'subtasks', ['task_id', 'position'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_subtasks_task_position', table_name='subtasks')
    op.drop_table('subtasks')
    op.drop_table('user_settings')
    op.drop_table('user_badges')
    op.drop_index('ix_tasks_user_status_position', table_name='tasks')
    op.drop_index('ix_tasks_user_due_date', table_name='tasks')
    op.drop_table('tasks')
    op.drop_table('daily_activity_logs')
    op.drop_table('users')
