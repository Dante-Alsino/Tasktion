"""Modelos ORM de gamificação: histórico diário de atividade e conquistas."""

import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import User


class DailyActivityLog(Base):
    """Uma linha por usuário/dia. Zera naturalmente métricas "de hoje" na virada de data."""

    __tablename__ = "daily_activity_logs"
    __table_args__ = (
        # O índice único (user_id, activity_date) já atende às consultas por usuário/período.
        UniqueConstraint("user_id", "activity_date", name="uq_daily_activity_logs_user_id_activity_date"),
        # xp_earned / subtasks_completed / tasks_completed aceitam valores negativos de
        # propósito: desmarcar no dia seguinte estorna a atividade registrada em outro dia.
        CheckConstraint("focus_sessions >= 0", name="focus_sessions_non_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    activity_date: Mapped[date]
    xp_earned: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    subtasks_completed: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    tasks_completed: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    focus_sessions: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    user: Mapped[User] = relationship(back_populates="activity_logs")


class UserBadge(Base):
    __tablename__ = "user_badges"
    # Garante o desbloqueio idempotente: o mesmo badge nunca é duplicado para um usuário.
    __table_args__ = (UniqueConstraint("user_id", "badge_code", name="uq_user_badges_user_id_badge_code"),)

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    badge_code: Mapped[str] = mapped_column(String(50))
    unlocked_at: Mapped[datetime] = mapped_column(server_default=func.now())

    user: Mapped[User] = relationship(back_populates="badges")
