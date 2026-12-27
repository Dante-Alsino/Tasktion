"""Rotas administrativas do Painel de Diagnóstico & Testes (`/api/admin/diagnostics/*`)."""

from fastapi import APIRouter, Body, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin_user
from app.models.user import User
from app.schemas.admin import (
    EnvironmentOverviewResponse,
    RunPytestRequest,
    RunPytestResponse,
    SelfCheckRequest,
    SelfCheckResponse,
)
from app.services.diagnostics_service import (
    get_environment_overview,
    run_pytest_suite,
    run_self_checks,
)

router = APIRouter(
    prefix="/api/admin/diagnostics",
    tags=["admin"],
    dependencies=[Depends(require_admin_user)],
)


@router.get("/overview", response_model=EnvironmentOverviewResponse)
async def read_diagnostics_overview(
    db: AsyncSession = Depends(get_db),
) -> EnvironmentOverviewResponse:
    return await get_environment_overview(db)


@router.post("/self-check", response_model=SelfCheckResponse)
async def execute_self_checks(
    payload: SelfCheckRequest = Body(default_factory=SelfCheckRequest),
    admin_user: User = Depends(require_admin_user),
    db: AsyncSession = Depends(get_db),
) -> SelfCheckResponse:
    return await run_self_checks(
        db,
        admin_user,
        include_ai_ping=payload.include_ai_ping,
    )


@router.post("/run-tests", response_model=RunPytestResponse)
async def execute_pytest_suite(
    payload: RunPytestRequest = Body(default_factory=RunPytestRequest),
) -> RunPytestResponse:
    return await run_pytest_suite(payload.scope)
