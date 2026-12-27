"""Schemas Pydantic v2 para tarefas Kanban, subtarefas e reordenação."""

import uuid
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.gamification import UnlockedBadgeResponse, UserStatsResponse

TaskDifficulty = Literal["Fácil", "Médio", "Demorado"]
TaskStatus = Literal["A Fazer", "Em Andamento", "Concluído"]

QUICK_WIN_MAX_MINUTES = 5


def _clean_tags(raw_tags: list[str]) -> list[str]:
    cleaned: list[str] = []
    seen: set[str] = set()
    for item in raw_tags:
        if not isinstance(item, str):
            raise ValueError("Cada tag deve ser uma string.")
        tag = item.strip().lstrip("#").strip()
        if not tag:
            continue
        if len(tag) > 40:
            raise ValueError("Cada tag pode ter no máximo 40 caracteres.")
        key = tag.lower()
        if key not in seen:
            seen.add(key)
            cleaned.append(tag)
    return cleaned


class SubtaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str = Field(min_length=1, max_length=500)
    xp_reward: int = Field(default=10, ge=0, le=500)
    estimated_minutes: int | None = Field(default=None, gt=0, le=1440)

    @field_validator("text")
    @classmethod
    def _clean_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("O texto da subtarefa não pode estar em branco.")
        return cleaned


class SubtaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    text: str | None = Field(default=None, min_length=1, max_length=500)
    estimated_minutes: int | None = Field(default=None, gt=0, le=1440)
    completed: bool | None = None

    @field_validator("text")
    @classmethod
    def _clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("O texto da subtarefa não pode estar em branco.")
        return cleaned


class SubtaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    task_id: uuid.UUID
    text: str
    xp_reward: int
    estimated_minutes: int | None
    is_quick_win: bool
    completed: bool
    position: int
    completed_at: datetime | None
    created_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _populate_quick_win(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "is_quick_win" in data:
                return data
            est = data.get("estimated_minutes")
            return {
                **data,
                "is_quick_win": est is not None and est <= QUICK_WIN_MAX_MINUTES,
            }

        if hasattr(data, "xp_reward") and hasattr(data, "task_id"):
            est = getattr(data, "estimated_minutes", None)
            return {
                "id": data.id,
                "task_id": data.task_id,
                "text": data.text,
                "xp_reward": data.xp_reward,
                "estimated_minutes": est,
                "is_quick_win": est is not None and est <= QUICK_WIN_MAX_MINUTES,
                "completed": data.completed,
                "position": data.position,
                "completed_at": data.completed_at,
                "created_at": data.created_at,
            }
        return data


class SubtaskCreatedResponse(SubtaskResponse):
    """Retorno da criação manual de subtarefa incluindo o status atualizado da tarefa pai."""

    parent_task_status: TaskStatus


class SubtaskMutationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    subtask: SubtaskResponse
    parent_task_status: TaskStatus
    user_stats: UserStatsResponse
    leveled_up: bool
    previous_level: int
    new_level: int
    newly_unlocked_badges: list[UnlockedBadgeResponse]


class SubtaskDeleteResponse(BaseModel):
    deleted_subtask_id: uuid.UUID
    parent_task_status: TaskStatus
    user_stats: UserStatsResponse


class SubtaskReorderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subtask_ids: list[uuid.UUID] = Field(min_length=1)

    @field_validator("subtask_ids")
    @classmethod
    def _no_duplicate_ids(cls, value: list[uuid.UUID]) -> list[uuid.UUID]:
        if len(set(value)) != len(value):
            raise ValueError("subtask_ids não pode conter IDs duplicados.")
        return value


class TaskCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=1, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    difficulty: TaskDifficulty = "Médio"
    status: TaskStatus = "A Fazer"
    due_date: datetime | None = None
    tags: list[str] = Field(default_factory=list, max_length=20)
    subtasks: list[SubtaskCreate] = Field(default_factory=list, max_length=50)

    @field_validator("title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("O título da tarefa não pode estar em branco.")
        return cleaned

    @field_validator("description")
    @classmethod
    def _clean_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("tags")
    @classmethod
    def _validate_tags(cls, value: list[str]) -> list[str]:
        return _clean_tags(value)


class TaskUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, min_length=1, max_length=300)
    description: str | None = Field(default=None, max_length=5000)
    difficulty: TaskDifficulty | None = None
    status: TaskStatus | None = None
    due_date: datetime | None = None
    tags: list[str] | None = Field(default=None, max_length=20)

    @field_validator("title")
    @classmethod
    def _clean_optional_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("O título da tarefa não pode estar em branco.")
        return cleaned

    @field_validator("description")
    @classmethod
    def _clean_optional_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("tags")
    @classmethod
    def _validate_optional_tags(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return _clean_tags(value)


class TaskResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    display_code: str
    title: str
    description: str | None
    difficulty: TaskDifficulty
    status: TaskStatus
    position: int
    due_date: datetime | None
    tags: list[str]
    subtasks: list[SubtaskResponse]
    total_xp: int
    earned_xp: int
    created_at: datetime
    updated_at: datetime

    @model_validator(mode="before")
    @classmethod
    def _populate_aggregates_and_sort_subtasks(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if {"total_xp", "earned_xp"} <= data.keys():
                return data
            subs = list(data.get("subtasks") or [])
            total_xp = sum(
                (s["xp_reward"] if isinstance(s, dict) else s.xp_reward) for s in subs
            )
            earned_xp = sum(
                (
                    s["awarded_xp"]
                    if isinstance(s, dict) and s.get("awarded_xp") is not None
                    else s["xp_reward"]
                    if isinstance(s, dict)
                    else s.awarded_xp
                    if getattr(s, "awarded_xp", None) is not None
                    else s.xp_reward
                )
                for s in subs
                if (s["completed"] if isinstance(s, dict) else s.completed)
            )
            return {**data, "total_xp": total_xp, "earned_xp": earned_xp}

        if hasattr(data, "display_code") and hasattr(data, "title"):
            raw_subs = list(getattr(data, "subtasks", []) or [])
            sorted_subs = sorted(raw_subs, key=lambda s: (s.position, s.created_at))
            total_xp = sum(s.xp_reward for s in sorted_subs)
            earned_xp = sum(
                (s.awarded_xp if getattr(s, "awarded_xp", None) is not None else s.xp_reward)
                for s in sorted_subs
                if s.completed
            )
            return {
                "id": data.id,
                "display_code": data.display_code,
                "title": data.title,
                "description": data.description,
                "difficulty": data.difficulty,
                "status": data.status,
                "position": data.position,
                "due_date": data.due_date,
                "tags": list(data.tags or []),
                "subtasks": sorted_subs,
                "total_xp": total_xp,
                "earned_xp": earned_xp,
                "created_at": data.created_at,
                "updated_at": data.updated_at,
            }
        return data


class TaskReorderItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    position: int = Field(ge=0)
    status: TaskStatus | None = None


class TaskReorderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[TaskReorderItem] = Field(min_length=1)

    @field_validator("items")
    @classmethod
    def _no_duplicate_task_ids(cls, value: list[TaskReorderItem]) -> list[TaskReorderItem]:
        ids = [item.id for item in value]
        if len(set(ids)) != len(ids):
            raise ValueError("items não pode conter IDs de tarefas duplicados.")
        return value


class TaskDeleteResponse(BaseModel):
    deleted_task_id: uuid.UUID


class TaskBatchCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    tasks: list[TaskCreate] = Field(min_length=1, max_length=10)
