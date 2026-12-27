"""Schemas Pydantic v2 do Painel Admin de Diagnóstico & Execução de Testes."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

DiagnosticStatus = Literal["passed", "failed", "skipped"]
PytestSuiteScope = Literal["unit", "integration", "e2e", "all"]
TestCaseStatus = Literal["passed", "failed", "error", "skipped"]


class SystemCountsResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    users: int = 0
    tasks: int = 0
    subtasks: int = 0
    badges_unlocked: int = 0


class EnvironmentOverviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    environment: str
    python_version: str
    database_status: Literal["connected", "unavailable"]
    database_latency_ms: float
    alembic_current_rev: str | None
    alembic_head_rev: str | None
    alembic_is_up_to_date: bool
    default_ai_provider: str
    default_ai_model: str
    pytest_available: bool
    counts: SystemCountsResponse


class DiagnosticCheckItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    category: str
    status: DiagnosticStatus
    duration_ms: float
    detail: str


class SelfCheckRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    include_ai_ping: bool = False


class SelfCheckResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    status: Literal["passed", "failed"]
    executed_at: datetime
    duration_ms: float
    total_checks: int
    passed_checks: int
    failed_checks: int
    skipped_checks: int
    checks: list[DiagnosticCheckItem] = Field(default_factory=list)


class RunPytestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scope: PytestSuiteScope = "unit"


class TestCaseOutcome(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    nodeid: str
    status: TestCaseStatus
    duration_ms: float
    message: str | None = None


class RunPytestResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    scope: PytestSuiteScope
    status: Literal["passed", "failed", "unavailable"]
    executed_at: datetime
    duration_seconds: float
    total: int
    passed: int
    failed: int
    errors: int
    skipped: int
    tests: list[TestCaseOutcome] = Field(default_factory=list)
    output_tail: str = ""


class AdminUserSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    email: str
    is_admin: bool
    level: int
    total_xp: int
    tasks_count: int
    ai_provider: str
    ai_model: str
    has_custom_api_key: bool
    created_at: datetime


class AdminResetPasswordRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    new_password: str = Field(min_length=8, max_length=128)


class AdminResetPasswordResponse(BaseModel):
    user_id: uuid.UUID
    email: str
    detail: str


class AdminUserDeleteResponse(BaseModel):
    deleted_user_id: uuid.UUID
    deleted_email: str
