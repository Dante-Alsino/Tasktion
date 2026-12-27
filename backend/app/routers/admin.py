"""Rotas administrativas: Diagnóstico & Testes (`/api/admin/diagnostics/*`) e Contas (`/api/admin/users/*`)."""

import uuid

from fastapi import APIRouter, Body, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_admin_user
from app.models.user import User
from app.schemas.admin import (
    AdminResetPasswordRequest,
    AdminResetPasswordResponse,
    AdminUserDeleteResponse,
    AdminUserSummary,
    EnvironmentOverviewResponse,
    RunPytestRequest,
    RunPytestResponse,
    SelfCheckRequest,
    SelfCheckResponse,
)
from app.services.diagnostics_service import (
    delete_user_account,
    get_environment_overview,
    list_registered_users,
    reset_user_password,
    run_pytest_suite,
    run_self_checks,
)

router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin_user)],
)


@router.get("/diagnostics/overview", response_model=EnvironmentOverviewResponse)
async def read_diagnostics_overview(
    db: AsyncSession = Depends(get_db),
) -> EnvironmentOverviewResponse:
    return await get_environment_overview(db)


@router.post("/diagnostics/self-check", response_model=SelfCheckResponse)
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


@router.post("/diagnostics/run-tests", response_model=RunPytestResponse)
async def execute_pytest_suite(
    payload: RunPytestRequest = Body(default_factory=RunPytestRequest),
) -> RunPytestResponse:
    return await run_pytest_suite(payload.scope)


@router.get("/users", response_model=list[AdminUserSummary])
async def read_registered_users(
    db: AsyncSession = Depends(get_db),
) -> list[AdminUserSummary]:
    return await list_registered_users(db)


@router.post("/users/{user_id}/reset-password", response_model=AdminResetPasswordResponse)
async def admin_reset_user_password(
    user_id: uuid.UUID,
    payload: AdminResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
) -> AdminResetPasswordResponse:
    return await reset_user_password(
        db,
        target_user_id=user_id,
        new_password=payload.new_password,
    )


@router.delete("/users/{user_id}", response_model=AdminUserDeleteResponse)
async def admin_delete_user(
    user_id: uuid.UUID,
    admin_user: User = Depends(require_admin_user),
    db: AsyncSession = Depends(get_db),
) -> AdminUserDeleteResponse:
    return await delete_user_account(
        db,
        target_user_id=user_id,
        admin_user=admin_user,
    )
