"""Modelos ORM de usuário e preferências."""

import uuid
from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Integer,
    String,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("total_xp >= 0", name="total_xp_non_negative"),
        CheckConstraint("streak >= 0", name="streak_non_negative"),
        CheckConstraint("record_streak >= 0", name="record_streak_non_negative"),
        CheckConstraint("task_seq_counter >= 0", name="task_seq_counter_non_negative"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(String(120))
    # A aplicação normaliza para minúsculas antes de gravar (Fase 2).
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))

    # Fonte única da verdade da gamificação: nível e XP corrente são derivados de `total_xp`.
    total_xp: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    streak: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    record_streak: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    last_activity_date: Mapped[date | None]
    # Contador por usuário usado para gerar `display_code` (TSK-001, TSK-002...).
    task_seq_counter: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    # `passive_deletes=True`: a exclusão em cascata fica a cargo do banco (ON DELETE CASCADE).
    settings: Mapped["UserSettings"] = relationship(
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True, uselist=False
    )
    tasks: Mapped[list["Task"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    activity_logs: Mapped[list["DailyActivityLog"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    badges: Mapped[list["UserBadge"]] = relationship(  # noqa: F821
        back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )


class UserSettings(Base):
    __tablename__ = "user_settings"
    __table_args__ = (
        CheckConstraint(
            "ai_provider IN ('groq', 'openai', 'gemini', 'openrouter', 'ollama')",
            name="ai_provider_valid",
        ),
        CheckConstraint("ai_style IN ('micro', 'balanced', 'technical')", name="ai_style_valid"),
        CheckConstraint("theme IN ('dark', 'light')", name="theme_valid"),
        CheckConstraint("daily_xp_goal > 0", name="daily_xp_goal_positive"),
        CheckConstraint("daily_tasks_goal > 0", name="daily_tasks_goal_positive"),
        CheckConstraint("pomodoro_minutes BETWEEN 1 AND 180", name="pomodoro_minutes_range"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    ai_provider: Mapped[str] = mapped_column(String(20), default="groq", server_default="groq")
    ai_model: Mapped[str] = mapped_column(
        String(120), default="openai/gpt-oss-20b", server_default="openai/gpt-oss-20b"
    )
    ai_style: Mapped[str] = mapped_column(String(20), default="balanced", server_default="balanced")
    # Chave própria do usuário. Nunca é retornada em texto aberto pela API (Fase 2).
    custom_api_key: Mapped[str | None] = mapped_column(String(512))
    daily_xp_goal: Mapped[int] = mapped_column(Integer, default=100, server_default="100")
    daily_tasks_goal: Mapped[int] = mapped_column(Integer, default=3, server_default="3")
    pomodoro_minutes: Mapped[int] = mapped_column(Integer, default=25, server_default="25")
    theme: Mapped[str] = mapped_column(String(10), default="dark", server_default="dark")
    timezone: Mapped[str] = mapped_column(
        String(64), default="America/Sao_Paulo", server_default="America/Sao_Paulo"
    )

    user: Mapped[User] = relationship(back_populates="settings")
