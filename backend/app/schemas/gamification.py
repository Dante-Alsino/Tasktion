"""Schemas Pydantic v2 para métricas de gamificação, analytics diário, foco e conquistas."""

import uuid
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class UnlockedBadgeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    title: str
    description: str
    icon: str
    unlocked_at: datetime | None = None


class BadgeCatalogItemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    code: str
    title: str
    description: str
    icon: str
    unlocked: bool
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


class DailyActivityPoint(BaseModel):
    activity_date: date
    xp_earned: int
    subtasks_completed: int
    tasks_completed: int
    focus_sessions: int


class UserAnalyticsResponse(BaseModel):
    user_stats: UserStatsResponse
    daily_xp_goal: int
    daily_tasks_goal: int
    daily_xp_progress_percent: int
    daily_tasks_progress_percent: int
    total_focus_sessions: int
    total_subtasks_completed: int
    total_tasks_completed: int
    last_7_days: list[DailyActivityPoint]
    last_30_days: list[DailyActivityPoint]
    badges: list[BadgeCatalogItemResponse]


class FocusRecommendationResponse(BaseModel):
    has_recommendation: bool
    task_id: uuid.UUID | None = None
    task_display_code: str | None = None
    task_title: str | None = None
    task_difficulty: str | None = None
    subtask_id: uuid.UUID | None = None
    subtask_text: str | None = None
    estimated_minutes: int | None = None
    is_quick_win: bool = False
    base_xp: int = 0
    bonus_xp: int = 0
    total_focus_xp: int = 0
    reason: str | None = None
