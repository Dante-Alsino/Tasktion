"""Rotas autenticadas de preferências e perfil do usuário (`/api/user/*`)."""

from http import HTTPStatus

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import encrypt_secret, get_current_user, mask_api_key
from app.models.user import User, UserSettings
from app.schemas.gamification import UserAnalyticsResponse, UserStatsResponse
from app.schemas.user import UserSettingsResponse, UserSettingsUpdate
from app.services.gamification_service import build_user_analytics, build_user_stats

router = APIRouter(prefix="/api/user", tags=["user"])


@router.get("/stats", response_model=UserStatsResponse)
async def get_user_stats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserStatsResponse:
    return await build_user_stats(db, current_user)


@router.get("/analytics", response_model=UserAnalyticsResponse)
async def get_user_analytics(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserAnalyticsResponse:
    return await build_user_analytics(db, current_user, days=30)


@router.get("/settings", response_model=UserSettingsResponse)
async def get_user_settings(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserSettingsResponse:
    user_settings = await db.get(UserSettings, current_user.id)
    if user_settings is None:
        cfg = get_settings()
        user_settings = UserSettings(
            user_id=current_user.id,
            ai_provider=cfg.IA_PROVIDER,
            ai_model=cfg.IA_MODEL,
        )
        db.add(user_settings)
        await db.commit()
        await db.refresh(user_settings)
    return UserSettingsResponse.model_validate(user_settings)


@router.patch("/settings", response_model=UserSettingsResponse)
async def update_user_settings(
    payload: UserSettingsUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserSettingsResponse:
    user_settings = await db.get(UserSettings, current_user.id)
    if user_settings is None:
        cfg = get_settings()
        user_settings = UserSettings(
            user_id=current_user.id,
            ai_provider=cfg.IA_PROVIDER,
            ai_model=cfg.IA_MODEL,
        )
        db.add(user_settings)

    updates = payload.model_dump(exclude_unset=True)

    if "custom_api_key" in updates:
        raw_key = updates.pop("custom_api_key")
        if raw_key is None or not raw_key.strip():
            user_settings.custom_api_key = None
        else:
            cleaned_key = raw_key.strip()
            if cleaned_key != mask_api_key(user_settings.custom_api_key):
                user_settings.custom_api_key = encrypt_secret(cleaned_key)

    for field_name, value in updates.items():
        if value is None:
            raise HTTPException(
                status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
                detail=f"O campo '{field_name}' não pode ser nulo.",
            )
        setattr(user_settings, field_name, value)

    await db.commit()
    await db.refresh(user_settings)
    return UserSettingsResponse.model_validate(user_settings)
