"""Testes unitários de segurança: Argon2id, JWT e mascaramento de chaves (`app.core.security`)."""

import uuid
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import HTTPException

from app.core.config import Settings
from app.core.security import (
    ENCRYPTED_SECRET_PREFIX,
    create_access_token,
    decode_access_token,
    decrypt_secret,
    encrypt_secret,
    hash_password,
    mask_api_key,
    verify_password,
)
from app.schemas.user import UserSettingsResponse

pytestmark = pytest.mark.unit

TEST_SECRET = "test-jwt-secret-with-at-least-32-chars-123456"


def _make_settings(secret: str = TEST_SECRET, expire_minutes: int = 60) -> Settings:
    return Settings(
        _env_file=None,
        JWT_SECRET_KEY=secret,
        JWT_EXPIRE_MINUTES=expire_minutes,
    )


# ----------------------------------------------------------------------------
# Hash e verificação de senhas
# ----------------------------------------------------------------------------
def test_password_hash_is_never_plaintext_and_uses_unique_salt() -> None:
    plain = "MinhaSenhaSegura!2026"
    hash_a = hash_password(plain)
    hash_b = hash_password(plain)

    assert plain not in hash_a
    assert hash_a.startswith("$argon2id$")
    assert hash_a != hash_b  # salt aleatório único por hash


def test_verify_password_accepts_correct_and_rejects_wrong_or_corrupt() -> None:
    plain = "SenhaCorreta#42"
    hashed = hash_password(plain)

    assert verify_password(plain, hashed) is True
    assert verify_password("SenhaErrada#42", hashed) is False
    assert verify_password(plain, "") is False
    assert verify_password(plain, "not-a-valid-argon2-hash") is False


# ----------------------------------------------------------------------------
# Geração e validação de JWT
# ----------------------------------------------------------------------------
def test_jwt_create_and_decode_roundtrip() -> None:
    settings = _make_settings()
    user_id = uuid.uuid4()

    token = create_access_token(user_id, settings=settings)
    decoded_id = decode_access_token(token, settings=settings)

    assert decoded_id == user_id


def test_jwt_rejects_expired_token_with_401() -> None:
    settings = _make_settings()
    token = create_access_token(
        uuid.uuid4(),
        expires_delta=timedelta(seconds=-10),
        settings=settings,
    )

    with pytest.raises(HTTPException) as exc_info:
        decode_access_token(token, settings=settings)
    assert exc_info.value.status_code == 401


def test_jwt_rejects_wrong_secret_and_tampered_signature() -> None:
    settings_a = _make_settings(secret="secret-a-" + "x" * 32)
    settings_b = _make_settings(secret="secret-b-" + "y" * 32)
    token = create_access_token(uuid.uuid4(), settings=settings_a)

    with pytest.raises(HTTPException) as exc_info:
        decode_access_token(token, settings=settings_b)
    assert exc_info.value.status_code == 401

    header, payload, signature = token.split(".")
    tampered_sig = ("A" if signature[0] != "A" else "B") + signature[1:]
    tampered_token = f"{header}.{payload}.{tampered_sig}"

    with pytest.raises(HTTPException) as exc_info_tampered:
        decode_access_token(tampered_token, settings=settings_a)
    assert exc_info_tampered.value.status_code == 401


def test_jwt_rejects_malformed_claims_or_empty_token() -> None:
    settings = _make_settings()
    now = datetime.now(UTC)

    token_bad_sub = jwt.encode(
        {"sub": "not-a-uuid", "exp": now + timedelta(minutes=5), "type": "access"},
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    token_wrong_type = jwt.encode(
        {"sub": str(uuid.uuid4()), "exp": now + timedelta(minutes=5), "type": "refresh"},
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    token_no_exp = jwt.encode(
        {"sub": str(uuid.uuid4()), "type": "access"},
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )

    for invalid_token in ("", "   ", "abc.def.ghi", token_bad_sub, token_wrong_type, token_no_exp):
        with pytest.raises(HTTPException) as exc_info:
            decode_access_token(invalid_token, settings=settings)
        assert exc_info.value.status_code == 401


# ----------------------------------------------------------------------------
# Mascaramento de API Keys
# ----------------------------------------------------------------------------
def test_mask_api_key_never_exposes_plaintext() -> None:
    assert mask_api_key(None) is None
    assert mask_api_key("") is None
    assert mask_api_key("   ") is None
    assert mask_api_key("abcd") == "****"
    assert mask_api_key("abcdef") == "ab****"
    assert mask_api_key("gsk_123456789a1b") == "gsk_****9a1b"


def test_user_settings_response_schema_always_masks_custom_api_key() -> None:
    raw_secret = "gsk_super_secret_token_9a1b"
    resp = UserSettingsResponse(
        ai_provider="groq",
        ai_model="openai/gpt-oss-20b",
        ai_style="balanced",
        has_custom_api_key=True,
        custom_api_key=raw_secret,
        daily_xp_goal=100,
        daily_tasks_goal=3,
        pomodoro_minutes=25,
        theme="dark",
    )
    assert resp.custom_api_key == "gsk_****9a1b"
    assert raw_secret not in resp.model_dump_json()


def test_encrypt_and_decrypt_secret_roundtrip_and_legacy_plaintext_compat() -> None:
    settings = _make_settings()
    raw_key = "gsk_super_secret_token_9a1b"

    encrypted = encrypt_secret(raw_key, settings=settings)
    assert encrypted is not None
    assert encrypted.startswith(ENCRYPTED_SECRET_PREFIX)
    assert raw_key not in encrypted

    assert decrypt_secret(encrypted, settings=settings) == raw_key
    # Retrocompatibilidade com valores legados salvos em texto plano
    assert decrypt_secret(raw_key, settings=settings) == raw_key
    assert mask_api_key(encrypted) == "gsk_****9a1b" or mask_api_key(
        decrypt_secret(encrypted, settings=settings)
    ) == "gsk_****9a1b"
    assert encrypt_secret("", settings=settings) is None
    assert decrypt_secret(None, settings=settings) is None


def test_rate_limiter_proxy_header_trust_and_stale_key_sweep() -> None:
    from types import SimpleNamespace

    from app.core.rate_limit import SlidingWindowRateLimiter, _extract_client_ip

    fake_req = SimpleNamespace(
        headers={"x-forwarded-for": "203.0.113.9, 10.0.0.1"},
        client=SimpleNamespace(host="127.0.0.1"),
    )
    assert _extract_client_ip(fake_req, trust_proxy_headers=False) == "127.0.0.1"
    assert _extract_client_ip(fake_req, trust_proxy_headers=True) == "203.0.113.9"

    limiter = SlidingWindowRateLimiter()
    limiter._hits["stale:ip"].append(0.0)
    limiter._sweep_expired(now=1000.0, max_age_seconds=60)
    assert "stale:ip" not in limiter._hits


def test_task_response_earned_xp_uses_awarded_xp_when_present() -> None:
    from app.schemas.task import TaskResponse

    now = datetime.now(UTC)
    task_id = uuid.uuid4()
    resp = TaskResponse.model_validate(
        {
            "id": task_id,
            "display_code": "TSK-001",
            "title": "Focar",
            "description": None,
            "difficulty": "Médio",
            "status": "Em Andamento",
            "position": 0,
            "due_date": None,
            "tags": [],
            "created_at": now,
            "updated_at": now,
            "subtasks": [
                {
                    "id": uuid.uuid4(),
                    "task_id": task_id,
                    "text": "Passo com bônus foco",
                    "xp_reward": 100,
                    "awarded_xp": 115,
                    "estimated_minutes": 10,
                    "completed": True,
                    "position": 0,
                    "completed_at": now,
                    "created_at": now,
                },
                {
                    "id": uuid.uuid4(),
                    "task_id": task_id,
                    "text": "Passo pendente",
                    "xp_reward": 50,
                    "awarded_xp": None,
                    "estimated_minutes": 10,
                    "completed": False,
                    "position": 1,
                    "completed_at": None,
                    "created_at": now,
                },
            ],
        }
    )
    assert resp.total_xp == 150
    assert resp.earned_xp == 115
