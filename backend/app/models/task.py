"""Modelos ORM de tarefas (cards pai) e subtarefas (passos)."""

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy import text as sql_text  # alias: `Subtask.text` (coluna) sombrearia a função
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import User


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        UniqueConstraint("user_id", "display_code", name="uq_tasks_user_id_display_code"),
        CheckConstraint("status IN ('A Fazer', 'Em Andamento', 'Concluído')", name="status_valid"),
        CheckConstraint("difficulty IN ('Fácil', 'Médio', 'Demorado')", name="difficulty_valid"),
        # Listagem do Kanban: filtra por usuário/coluna e ordena por posição.
        Index("ix_tasks_user_status_position", "user_id", "status", "position"),
        Index("ix_tasks_user_due_date", "user_id", "due_date"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=sql_text("gen_random_uuid()")
    )
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Código legível e sequencial por usuário (TSK-001). A PK real é o UUID.
    display_code: Mapped[str] = mapped_column(String(20))
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str | None] = mapped_column(Text)
    difficulty: Mapped[str] = mapped_column(String(20), default="Médio", server_default="Médio")
    status: Mapped[str] = mapped_column(String(20), default="A Fazer", server_default="A Fazer")
    # Ordenação determinística dentro da coluna (base do Drag-and-Drop).
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    due_date: Mapped[datetime | None]
    tags: Mapped[list[Any]] = mapped_column(
        JSONB, default=list, server_default=sql_text("'[]'::jsonb")
    )
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())

    user: Mapped[User] = relationship(back_populates="tasks")
    subtasks: Mapped[list["Subtask"]] = relationship(
        back_populates="task",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="Subtask.position",
    )


class Subtask(Base):
    __tablename__ = "subtasks"
    __table_args__ = (
        CheckConstraint("xp_reward >= 0", name="xp_reward_non_negative"),
        CheckConstraint(
            "awarded_xp IS NULL OR awarded_xp >= 0", name="awarded_xp_non_negative"
        ),
        CheckConstraint(
            "estimated_minutes IS NULL OR estimated_minutes > 0", name="estimated_minutes_positive"
        ),
        Index("ix_subtasks_task_position", "task_id", "position"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=sql_text("gen_random_uuid()")
    )
    task_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"))
    text: Mapped[str] = mapped_column(String(500))
    xp_reward: Mapped[int] = mapped_column(Integer, default=10, server_default="10")
    # XP efetivamente concedido ao concluir (ex.: xp_reward + 15% no Modo Foco), garantindo estorno simétrico.
    awarded_xp: Mapped[int | None] = mapped_column(Integer)
    # Alimenta o selo "Vitória Rápida" (<= 5 min).
    estimated_minutes: Mapped[int | None] = mapped_column(Integer)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, server_default=sql_text("false"))
    position: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    completed_at: Mapped[datetime | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())

    task: Mapped[Task] = relationship(back_populates="subtasks")
