"""Regras de negócio de cadastro e autenticação multi-usuário."""

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    hash_password,
    verify_dummy_password,
    verify_password,
)
from app.models.user import User, UserSettings
from app.schemas.auth import LoginRequest, RegisterRequest


async def register_user(db: AsyncSession, payload: RegisterRequest) -> tuple[User, str]:
    """Cria um novo usuário e seu `UserSettings` padrão na mesma transação atômica."""
    normalized_email = payload.email.strip().lower()
    existing = await db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Já existe uma conta cadastrada com este e-mail.",
        )

    cfg = get_settings()
    user = User(
        name=payload.name,
        email=normalized_email,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()

    db.add(
        UserSettings(
            user_id=user.id,
            ai_provider=cfg.IA_PROVIDER,
            ai_model=cfg.IA_MODEL,
        )
    )

    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Já existe uma conta cadastrada com este e-mail.",
        ) from exc

    await db.refresh(user)
    token = create_access_token(user.id)
    return user, token


async def authenticate_user(db: AsyncSession, payload: LoginRequest) -> tuple[User, str]:
    """Autentica credenciais de e-mail/senha e emite um token JWT de acesso."""
    normalized_email = payload.email.strip().lower()
    user = await db.scalar(select(User).where(User.email == normalized_email))
    if user is None:
        verify_dummy_password(payload.password)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha inválidos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-mail ou senha inválidos.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = create_access_token(user.id)
    return user, token
