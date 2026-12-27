"""Segurança da aplicação: hash de senhas (Argon2id), tokens JWT e autenticação."""

import base64
import hashlib
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.models.user import User

_password_hasher = PasswordHasher()
# Hash pré-computado para mitigar enumeração de e-mails por canal lateral de tempo no login.
_DUMMY_PASSWORD_HASH = _password_hasher.hash("tasktion-dummy-timing-guard-password")

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized_exception(detail: str = "Token inválido ou expirado.") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def hash_password(plain_password: str) -> str:
    """Gera hash Argon2id com salt criptográfico aleatório."""
    return _password_hasher.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verifica uma senha contra seu hash Argon2id sem vazar exceções internas."""
    if not password_hash:
        return False
    try:
        return _password_hasher.verify(password_hash, plain_password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


def verify_dummy_password(plain_password: str) -> None:
    """Executa uma verificação descartável para equilibrar o tempo de resposta quando o usuário não existe."""
    verify_password(plain_password, _DUMMY_PASSWORD_HASH)


def create_access_token(
    subject: str | uuid.UUID,
    *,
    expires_delta: timedelta | None = None,
    settings: Settings | None = None,
) -> str:
    """Cria um JWT assinado contendo o `user_id` em `sub` e expiração obrigatória em `exp`."""
    cfg = settings or get_settings()
    now = datetime.now(UTC)
    delta = (
        expires_delta
        if expires_delta is not None
        else timedelta(minutes=cfg.JWT_EXPIRE_MINUTES)
    )
    payload = {
        "sub": str(subject),
        "iat": now,
        "exp": now + delta,
        "type": "access",
    }
    return jwt.encode(payload, cfg.JWT_SECRET_KEY, algorithm=cfg.JWT_ALGORITHM)


def decode_access_token(
    token: str,
    *,
    settings: Settings | None = None,
) -> uuid.UUID:
    """Valida assinatura, expiração e formato do `sub` de um JWT, retornando o `UUID` do usuário."""
    if not token or not token.strip():
        raise _unauthorized_exception()

    cfg = settings or get_settings()
    try:
        payload = jwt.decode(
            token,
            cfg.JWT_SECRET_KEY,
            algorithms=[cfg.JWT_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise _unauthorized_exception() from exc

    if payload.get("type") != "access":
        raise _unauthorized_exception()

    try:
        return uuid.UUID(str(payload["sub"]))
    except (ValueError, TypeError, KeyError) as exc:
        raise _unauthorized_exception() from exc


ENCRYPTED_SECRET_PREFIX = "enc:v1:"


def _build_fernet(*, settings: Settings | None = None) -> Fernet:
    cfg = settings or get_settings()
    seed = (
        cfg.ENCRYPTION_KEY.get_secret_value()
        if cfg.ENCRYPTION_KEY is not None and cfg.ENCRYPTION_KEY.get_secret_value().strip()
        else cfg.JWT_SECRET_KEY
    )
    derived_key = base64.urlsafe_b64encode(hashlib.sha256(seed.encode("utf-8")).digest())
    return Fernet(derived_key)


def encrypt_secret(
    raw_value: str | None,
    *,
    settings: Settings | None = None,
) -> str | None:
    """Cifra um segredo (ex.: `custom_api_key`) em repouso com Fernet (`enc:v1:...`)."""
    if raw_value is None:
        return None
    cleaned = raw_value.strip()
    if not cleaned:
        return None
    if cleaned.startswith(ENCRYPTED_SECRET_PREFIX):
        return cleaned
    token = _build_fernet(settings=settings).encrypt(cleaned.encode("utf-8")).decode("ascii")
    return f"{ENCRYPTED_SECRET_PREFIX}{token}"


def decrypt_secret(
    stored_value: str | None,
    *,
    settings: Settings | None = None,
) -> str | None:
    """Decifra um segredo `enc:v1:...`. Mantém retrocompatibilidade com chaves legadas em texto puro."""
    if stored_value is None:
        return None
    cleaned = stored_value.strip()
    if not cleaned:
        return None
    if not cleaned.startswith(ENCRYPTED_SECRET_PREFIX):
        return cleaned
    ciphertext = cleaned[len(ENCRYPTED_SECRET_PREFIX) :]
    try:
        return _build_fernet(settings=settings).decrypt(ciphertext.encode("ascii")).decode("utf-8")
    except (InvalidToken, ValueError):
        return None


def mask_api_key(raw_key: str | None) -> str | None:
    """Mascara uma chave de API para exibição segura (ex.: `'gsk_****9a1b'`), nunca expondo o segredo."""
    if raw_key is None:
        return None
    cleaned = decrypt_secret(raw_key)
    if not cleaned:
        return None
    if len(cleaned) <= 4:
        return "****"
    if len(cleaned) <= 8:
        return f"{cleaned[:2]}****"
    return f"{cleaned[:4]}****{cleaned[-4:]}"


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Dependência FastAPI que autentica a requisição via `Authorization: Bearer <jwt>`."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise _unauthorized_exception("Credenciais de autenticação ausentes.")

    user_id = decode_access_token(credentials.credentials)
    user = await db.get(User, user_id)
    if user is None:
        raise _unauthorized_exception("Usuário não encontrado ou sessão inválida.")
    return user


def is_admin_email(email: str | None, *, settings: Settings | None = None) -> bool:
    """Verifica se o e-mail pertence à lista `ADMIN_EMAILS` configurada no servidor."""
    if not email or not email.strip():
        return False
    cfg = settings or get_settings()
    return email.strip().lower() in set(cfg.ADMIN_EMAILS)


async def require_admin_user(
    current_user: User = Depends(get_current_user),
) -> User:
    """Dependência FastAPI que restringe rotas administrativas aos e-mails em `ADMIN_EMAILS`."""
    if not is_admin_email(current_user.email):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso restrito ao administrador do sistema.",
        )
    return current_user
