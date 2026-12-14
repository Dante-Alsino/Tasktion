"""Schemas Pydantic v2 de usuário e preferências (`User`, `UserSettings`)."""

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.core.security import mask_api_key

AIProvider = Literal["groq", "openrouter", "ollama"]
AIStyle = Literal["micro", "balanced", "technical"]
ThemeMode = Literal["dark", "light"]

_BASE_REQUIRED_XP = 150
_LEVEL_GROWTH_FACTOR = 1.5


def _derive_level_fields(total_xp: int) -> tuple[int, int, int]:
    """Deriva `(level, xp_no_nivel, required_xp)` de forma determinística a partir de `total_xp`."""
    level = 1
    remaining_xp = max(0, int(total_xp))
    required_xp = _BASE_REQUIRED_XP
    while remaining_xp >= required_xp:
        remaining_xp -= required_xp
        level += 1
        required_xp = int(required_xp * _LEVEL_GROWTH_FACTOR)
    return level, remaining_xp, required_xp


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: str
    total_xp: int
    level: int
    xp: int
    required_xp: int
    streak: int
    record_streak: int
    last_activity_date: date | None
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _populate_derived_level_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if {"level", "xp", "required_xp"} <= data.keys():
                return data
            total_xp = data.get("total_xp", 0)
            level, xp, required_xp = _derive_level_fields(total_xp)
            return {**data, "level": level, "xp": xp, "required_xp": required_xp}

        if hasattr(data, "total_xp"):
            level, xp, required_xp = _derive_level_fields(data.total_xp)
            return {
                "id": data.id,
                "name": data.name,
                "email": data.email,
                "total_xp": data.total_xp,
                "level": level,
                "xp": xp,
                "required_xp": required_xp,
                "streak": data.streak,
                "record_streak": data.record_streak,
                "last_activity_date": data.last_activity_date,
                "created_at": data.created_at,
            }
        return data


class UserSettingsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ai_provider: AIProvider
    ai_model: str
    ai_style: AIStyle
    has_custom_api_key: bool
    custom_api_key: str | None
    daily_xp_goal: int
    daily_tasks_goal: int
    pomodoro_minutes: int
    theme: ThemeMode

    @model_validator(mode="before")
    @classmethod
    def _compute_has_key_and_mask(cls, data: Any) -> Any:
        if isinstance(data, dict):
            raw_key = data.get("custom_api_key")
            has_key = data.get(
                "has_custom_api_key",
                bool(isinstance(raw_key, str) and raw_key.strip()),
            )
            return {
                **data,
                "has_custom_api_key": has_key,
                "custom_api_key": mask_api_key(raw_key),
            }

        if hasattr(data, "ai_provider"):
            raw_key = getattr(data, "custom_api_key", None)
            return {
                "ai_provider": data.ai_provider,
                "ai_model": data.ai_model,
                "ai_style": data.ai_style,
                "has_custom_api_key": bool(isinstance(raw_key, str) and raw_key.strip()),
                "custom_api_key": mask_api_key(raw_key),
                "daily_xp_goal": data.daily_xp_goal,
                "daily_tasks_goal": data.daily_tasks_goal,
                "pomodoro_minutes": data.pomodoro_minutes,
                "theme": data.theme,
            }
        return data

    @field_validator("custom_api_key", mode="after")
    @classmethod
    def _ensure_masked(cls, value: str | None) -> str | None:
        return mask_api_key(value)


class UserSettingsUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ai_provider: AIProvider | None = None
    ai_model: str | None = Field(default=None, min_length=1, max_length=120)
    ai_style: AIStyle | None = None
    custom_api_key: str | None = Field(default=None, max_length=512)
    daily_xp_goal: int | None = Field(default=None, gt=0, le=100_000)
    daily_tasks_goal: int | None = Field(default=None, gt=0, le=1_000)
    pomodoro_minutes: int | None = Field(default=None, ge=1, le=180)
    theme: ThemeMode | None = None

    @field_validator("ai_model")
    @classmethod
    def _strip_ai_model(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("ai_model não pode ser vazio.")
        return cleaned
