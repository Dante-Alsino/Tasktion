"""Schemas Pydantic v2 para métricas de gamificação, progresso diário e conquistas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict


class UnlockedBadgeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    title: str
    description: str
    icon: str
    unlocked_at: datetime | None = None


class UserStatsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    level: int
    xp: int
    required_xp: int
    total_xp: int
    xp_to_next_level: int
    progress_percent: int
    streak: int
    record_streak: int
    today_xp: int
    today_subtasks: int
    today_tasks: int
    total_tasks_to_do_today: int
    focus_sessions_today: int
