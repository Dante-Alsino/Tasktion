"""Schemas Pydantic v2 da API Tasktion."""

from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse
from app.schemas.gamification import UnlockedBadgeResponse, UserStatsResponse
from app.schemas.task import (
    SubtaskCreate,
    SubtaskCreatedResponse,
    SubtaskDeleteResponse,
    SubtaskMutationResponse,
    SubtaskReorderRequest,
    SubtaskResponse,
    SubtaskUpdate,
    TaskCreate,
    TaskDeleteResponse,
    TaskDifficulty,
    TaskReorderItem,
    TaskReorderRequest,
    TaskResponse,
    TaskStatus,
    TaskUpdate,
)
from app.schemas.user import UserResponse, UserSettingsResponse, UserSettingsUpdate

__all__ = [
    "LoginRequest",
    "RegisterRequest",
    "SubtaskCreate",
    "SubtaskCreatedResponse",
    "SubtaskDeleteResponse",
    "SubtaskMutationResponse",
    "SubtaskReorderRequest",
    "SubtaskResponse",
    "SubtaskUpdate",
    "TaskCreate",
    "TaskDeleteResponse",
    "TaskDifficulty",
    "TaskReorderItem",
    "TaskReorderRequest",
    "TaskResponse",
    "TaskStatus",
    "TaskUpdate",
    "TokenResponse",
    "UnlockedBadgeResponse",
    "UserResponse",
    "UserSettingsResponse",
    "UserSettingsUpdate",
    "UserStatsResponse",
]
