"""Schemas Pydantic v2 para entrada/saída dos endpoints de IA e validação rigorosa de LLMs."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator

from app.schemas.task import TaskDifficulty, TaskResponse, _clean_tags
from app.schemas.user import AIProvider


# ----------------------------------------------------------------------------
# Validação rigorosa do payload JSON retornado pelos LLMs (dados não confiáveis)
# ----------------------------------------------------------------------------
class AISubtaskDraft(BaseModel):
    model_config = ConfigDict(extra="ignore")

    text: str = Field(min_length=1, max_length=500)
    xp_reward: int = Field(ge=5, le=150)
    estimated_minutes: int = Field(ge=1, le=480)

    @field_validator("text")
    @classmethod
    def _clean_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("O texto da subtarefa gerada não pode ser vazio.")
        return cleaned


class AIBreakdownSuccessPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: Literal["success"]
    suggested_title: str = Field(min_length=1, max_length=300)
    summary_description: str = Field(default="", max_length=2000)
    difficulty: TaskDifficulty
    suggested_tags: list[str] = Field(default_factory=list, max_length=10)
    subtasks: list[AISubtaskDraft] = Field(min_length=1, max_length=12)

    @field_validator("suggested_title")
    @classmethod
    def _clean_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("suggested_title não pode ser vazio.")
        return cleaned

    @field_validator("summary_description")
    @classmethod
    def _clean_summary(cls, value: str) -> str:
        return value.strip()

    @field_validator("suggested_tags")
    @classmethod
    def _normalize_tags(cls, value: list[str]) -> list[str]:
        return _clean_tags(value)


class AIClarificationNeededPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: Literal["clarification_needed"]
    questions: list[str] = Field(min_length=1, max_length=5)

    @field_validator("questions")
    @classmethod
    def _clean_questions(cls, value: list[str]) -> list[str]:
        cleaned = [q.strip() for q in value if isinstance(q, str) and q.strip()]
        if not cleaned:
            raise ValueError("A lista de perguntas de clarificação não pode ser vazia.")
        return cleaned


class AIWeeklyCardDraft(BaseModel):
    model_config = ConfigDict(extra="ignore")

    suggested_title: str = Field(min_length=1, max_length=300)
    summary_description: str = Field(default="", max_length=2000)
    difficulty: TaskDifficulty
    suggested_tags: list[str] = Field(default_factory=list, max_length=10)
    due_date: datetime | None = None
    subtasks: list[AISubtaskDraft] = Field(min_length=1, max_length=12)

    @field_validator("suggested_title")
    @classmethod
    def _clean_card_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("suggested_title não pode ser vazio.")
        return cleaned

    @field_validator("summary_description")
    @classmethod
    def _clean_card_summary(cls, value: str) -> str:
        return value.strip()

    @field_validator("suggested_tags")
    @classmethod
    def _normalize_card_tags(cls, value: list[str]) -> list[str]:
        return _clean_tags(value)

    @field_validator("due_date", mode="before")
    @classmethod
    def _parse_optional_due_date(cls, value: Any) -> Any:
        if value is None:
            return None
        if isinstance(value, str):
            cleaned = value.strip()
            if not cleaned or cleaned.lower() in ("null", "none"):
                return None
            if len(cleaned) == 10 and cleaned[4] == "-" and cleaned[7] == "-":
                return f"{cleaned}T23:59:00+00:00"
            return cleaned
        return value


class AIWeeklyPlanSuccessPayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    status: Literal["success"]
    week_summary: str = Field(default="", max_length=1000)
    cards: list[AIWeeklyCardDraft] = Field(min_length=2, max_length=7)

    @field_validator("week_summary")
    @classmethod
    def _clean_week_summary(cls, value: str) -> str:
        return value.strip()


AIBreakdownResult = Annotated[
    AIBreakdownSuccessPayload | AIClarificationNeededPayload,
    Field(discriminator="status"),
]

AIWeeklyPlanResult = Annotated[
    AIWeeklyPlanSuccessPayload | AIClarificationNeededPayload,
    Field(discriminator="status"),
]

_BREAKDOWN_RESULT_ADAPTER: TypeAdapter[AIBreakdownResult] = TypeAdapter(AIBreakdownResult)
_WEEKLY_PLAN_RESULT_ADAPTER: TypeAdapter[AIWeeklyPlanResult] = TypeAdapter(AIWeeklyPlanResult)


def validate_ai_breakdown_payload(
    raw_data: Any,
) -> AIBreakdownSuccessPayload | AIClarificationNeededPayload:
    """Valida estritamente o dicionário JSON do LLM contra o contrato `AIBreakdownResult`."""
    return _BREAKDOWN_RESULT_ADAPTER.validate_python(raw_data)


def validate_ai_rebuild_payload(raw_data: Any) -> AIBreakdownSuccessPayload:
    """Valida o retorno de reestruturação (que deve sempre resultar em `status == 'success'`)."""
    return AIBreakdownSuccessPayload.model_validate(raw_data)


def validate_ai_weekly_plan_payload(
    raw_data: Any,
) -> AIWeeklyPlanSuccessPayload | AIClarificationNeededPayload:
    """Valida estritamente o rascunho semanal (2 a 7 cards ou clarificação)."""
    return _WEEKLY_PLAN_RESULT_ADAPTER.validate_python(raw_data)


# ----------------------------------------------------------------------------
# Contratos HTTP dos endpoints de IA
# ----------------------------------------------------------------------------
class AIBreakdownRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    task_text: str = Field(min_length=1, max_length=500)
    due_date: datetime | None = None
    clarification_questions: list[str] = Field(default_factory=list, max_length=10)
    clarification_context: list[str] | str | None = None

    @field_validator("task_text")
    @classmethod
    def _clean_task_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("task_text não pode estar em branco.")
        return cleaned

    def normalized_clarifications(self) -> list[str]:
        if self.clarification_context is None:
            return []
        if isinstance(self.clarification_context, str):
            cleaned = self.clarification_context.strip()
            return [cleaned] if cleaned else []
        return [
            item.strip()
            for item in self.clarification_context
            if isinstance(item, str) and item.strip()
        ]


class AIBreakdownResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: Literal["success", "clarification_needed"]
    questions: list[str] = Field(default_factory=list)
    task: TaskResponse | None = None
    provider: AIProvider
    model: str


class TaskRebuildRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    feedback: str = Field(default="", max_length=1000)
    preserve_completed: bool = True

    @field_validator("feedback")
    @classmethod
    def _clean_feedback(cls, value: str) -> str:
        return value.strip()


class TaskRebuildResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: Literal["success"] = "success"
    task: TaskResponse
    preserved_subtasks_count: int
    provider: AIProvider
    model: str


class AITestConnectionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ai_provider: AIProvider | None = None
    ai_model: str | None = Field(default=None, min_length=1, max_length=120)
    custom_api_key: str | None = Field(default=None, max_length=512)

    @field_validator("ai_model")
    @classmethod
    def _strip_optional_model(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("ai_model não pode estar em branco.")
        return cleaned


class AITestConnectionResponse(BaseModel):
    ok: bool = True
    provider: AIProvider
    model: str
    latency_ms: int
    detail: str


class AIErrorResponse(BaseModel):
    code: Literal["AI_UNAVAILABLE"] = "AI_UNAVAILABLE"
    detail: str


class AIWeeklyPlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    weekly_goal: str = Field(min_length=5, max_length=2500)
    clarification_questions: list[str] = Field(default_factory=list, max_length=10)
    clarification_context: list[str] | str | None = None

    @field_validator("weekly_goal")
    @classmethod
    def _clean_weekly_goal(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Descreva seu objetivo semanal com pelo menos 5 caracteres.")
        return cleaned

    def normalized_clarifications(self) -> list[str]:
        if self.clarification_context is None:
            return []
        if isinstance(self.clarification_context, str):
            cleaned = self.clarification_context.strip()
            return [cleaned] if cleaned else []
        return [
            item.strip()
            for item in self.clarification_context
            if isinstance(item, str) and item.strip()
        ]


class AIWeeklyPlanResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: Literal["success", "clarification_needed"]
    questions: list[str] = Field(default_factory=list)
    week_summary: str = ""
    cards: list[AIWeeklyCardDraft] = Field(default_factory=list)
    existing_open_tasks_count: int = 0
    provider: AIProvider
    model: str
