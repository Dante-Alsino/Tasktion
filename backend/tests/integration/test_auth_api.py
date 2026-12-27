"""Portão da Fase 2: cadastro, login, JWT `/api/auth/me`, `/api/user/settings` e isolamento."""

import uuid
from datetime import timedelta

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import ENCRYPTED_SECRET_PREFIX, create_access_token, decrypt_secret
from app.models.user import User, UserSettings

pytestmark = pytest.mark.integration


# ----------------------------------------------------------------------------
# Cadastro (POST /api/auth/register)
# ----------------------------------------------------------------------------
async def test_register_creates_user_default_settings_and_hashes_password(
    api_client: AsyncClient,
    db_session: AsyncSession,
) -> None:
    plain_password = "PasswordSegura123!"
    res = await api_client.post(
        "/api/auth/register",
        json={
            "name": "  Grace Hopper  ",
            "email": "Grace.Hopper@Example.COM",
            "password": plain_password,
        },
    )
    assert res.status_code == 201, res.text
    body = res.json()

    assert body["token_type"] == "bearer"
    assert isinstance(body["access_token"], str) and len(body["access_token"]) > 20
    user_payload = body["user"]
    assert user_payload["name"] == "Grace Hopper"
    assert user_payload["email"] == "grace.hopper@example.com"
    assert (user_payload["level"], user_payload["xp"], user_payload["required_xp"]) == (1, 0, 150)
    assert "password" not in user_payload
    assert "password_hash" not in user_payload

    # Verifica estado real no PostgreSQL
    user_db = await db_session.scalar(
        select(User).where(User.email == "grace.hopper@example.com")
    )
    assert user_db is not None
    assert user_db.password_hash != plain_password
    assert user_db.password_hash.startswith("$argon2id$")

    settings_db = await db_session.get(UserSettings, user_db.id)
    assert settings_db is not None
    assert settings_db.ai_style == "balanced"
    assert settings_db.theme == "dark"
    assert settings_db.daily_xp_goal == 100
    assert settings_db.daily_tasks_goal == 3
    assert settings_db.pomodoro_minutes == 25
    assert settings_db.custom_api_key is None


async def test_register_duplicate_email_returns_409_case_insensitive(
    api_client: AsyncClient,
) -> None:
    payload = {"name": "Alan Turing", "email": "alan@example.com", "password": "Password123!"}
    first = await api_client.post("/api/auth/register", json=payload)
    assert first.status_code == 201

    duplicate = await api_client.post(
        "/api/auth/register",
        json={"name": "Outro Alan", "email": "ALAN@EXAMPLE.COM", "password": "OutraPassword123!"},
    )
    assert duplicate.status_code == 409


async def test_register_rejects_short_password_and_blank_name(api_client: AsyncClient) -> None:
    short_pw = await api_client.post(
        "/api/auth/register",
        json={"name": "Ada", "email": "ada@example.com", "password": "1234567"},
    )
    assert short_pw.status_code == 422

    blank_name = await api_client.post(
        "/api/auth/register",
        json={"name": "   ", "email": "ada@example.com", "password": "Password123!"},
    )
    assert blank_name.status_code == 422


# ----------------------------------------------------------------------------
# Login e Sessão (POST /api/auth/login & GET /api/auth/me)
# ----------------------------------------------------------------------------
async def test_login_succeeds_with_valid_credentials_and_rejects_invalid(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    await register_user_helper(
        name="Margaret Hamilton",
        email="margaret@example.com",
        password="Apollo11Password!",
    )

    wrong_pw = await api_client.post(
        "/api/auth/login",
        json={"email": "margaret@example.com", "password": "WrongPassword!"},
    )
    assert wrong_pw.status_code == 401

    unknown_email = await api_client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "Apollo11Password!"},
    )
    assert unknown_email.status_code == 401

    valid = await api_client.post(
        "/api/auth/login",
        json={"email": "MARGARET@example.com", "password": "Apollo11Password!"},
    )
    assert valid.status_code == 200
    token = valid.json()["access_token"]

    me = await api_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "margaret@example.com"


async def test_protected_endpoints_require_valid_bearer_token(
    api_client: AsyncClient,
) -> None:
    # Sem header Authorization -> 401
    no_header = await api_client.get("/api/auth/me")
    assert no_header.status_code == 401

    # Esquema incorreto -> 401
    basic_scheme = await api_client.get("/api/auth/me", headers={"Authorization": "Basic abcdef"})
    assert basic_scheme.status_code == 401

    # Token expirado -> 401
    expired = create_access_token(uuid.uuid4(), expires_delta=timedelta(seconds=-5))
    expired_res = await api_client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {expired}"}
    )
    assert expired_res.status_code == 401

    # Token válido mas para usuário inexistente/deletado -> 401
    ghost_token = create_access_token(uuid.uuid4())
    ghost_res = await api_client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {ghost_token}"}
    )
    assert ghost_res.status_code == 401


# ----------------------------------------------------------------------------
# Configurações do Usuário e Mascaramento de Chave (GET & PATCH /api/user/settings)
# ----------------------------------------------------------------------------
async def test_user_settings_masks_custom_api_key_and_preserves_or_clears_properly(
    api_client: AsyncClient,
    db_session: AsyncSession,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="settings@example.com")
    headers = auth["headers"]
    user_id = uuid.UUID(auth["user"]["id"])

    # Leitura inicial padrão
    initial = await api_client.get("/api/user/settings", headers=headers)
    assert initial.status_code == 200
    assert initial.json()["custom_api_key"] is None
    assert initial.json()["has_custom_api_key"] is False

    # Salva custom_api_key: banco guarda inteira, API devolve mascarada
    raw_key = "gsk_super_secret_key_value_9a1b"
    patched = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={"custom_api_key": raw_key, "theme": "light", "pomodoro_minutes": 40},
    )
    assert patched.status_code == 200
    assert patched.json()["custom_api_key"] == "gsk_****9a1b"
    assert patched.json()["has_custom_api_key"] is True
    assert patched.json()["theme"] == "light"
    assert patched.json()["pomodoro_minutes"] == 40
    assert raw_key not in patched.text

    # Confirma persistência criptografada no banco (nunca texto plano) e mascaramento em novo GET
    db_session.expire_all()
    settings_db = await db_session.get(UserSettings, user_id)
    assert settings_db is not None
    assert settings_db.custom_api_key is not None
    assert settings_db.custom_api_key.startswith(ENCRYPTED_SECRET_PREFIX)
    assert raw_key not in settings_db.custom_api_key
    assert decrypt_secret(settings_db.custom_api_key) == raw_key

    fetched = await api_client.get("/api/user/settings", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["custom_api_key"] == "gsk_****9a1b"
    assert fetched.json()["timezone"] == "America/Sao_Paulo"
    assert raw_key not in fetched.text

    # PATCH parcial sem enviar custom_api_key mantém a chave intacta e permite alterar fuso horário
    partial = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={"daily_xp_goal": 250, "timezone": "America/Manaus"},
    )
    assert partial.status_code == 200
    assert partial.json()["daily_xp_goal"] == 250
    assert partial.json()["timezone"] == "America/Manaus"
    assert partial.json()["custom_api_key"] == "gsk_****9a1b"

    # Reenviar acidentalmente a própria máscara não corrompe a chave real no banco
    resend_mask = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={"custom_api_key": "gsk_****9a1b"},
    )
    assert resend_mask.status_code == 200
    db_session.expire_all()
    settings_db_after_mask = await db_session.get(UserSettings, user_id)
    assert settings_db_after_mask is not None
    assert decrypt_secret(settings_db_after_mask.custom_api_key) == raw_key

    # Enviar string vazia limpa a chave
    cleared = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={"custom_api_key": ""},
    )
    assert cleared.status_code == 200
    assert cleared.json()["custom_api_key"] is None
    assert cleared.json()["has_custom_api_key"] is False


async def test_user_settings_rejects_invalid_values(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="validation@example.com")
    headers = auth["headers"]

    for bad_payload in (
        {"ai_provider": "skynet"},
        {"pomodoro_minutes": 0},
        {"pomodoro_minutes": 200},
        {"daily_xp_goal": 0},
        {"theme": None},
        {"timezone": "Invalid/Timezone"},
    ):
        res = await api_client.patch("/api/user/settings", headers=headers, json=bad_payload)
        assert res.status_code == 422, f"Esperado 422 para {bad_payload}, veio {res.status_code}"


async def test_login_rate_limit_returns_429_with_retry_after(
    api_client: AsyncClient,
) -> None:
    """Exceder o limite de tentativas em /api/auth/login retorna 429 Too Many Requests."""
    for _ in range(15):
        res = await api_client.post(
            "/api/auth/login",
            json={"email": "nobody@example.com", "password": "WrongPassword123!"},
        )
        assert res.status_code == 401

    blocked = await api_client.post(
        "/api/auth/login",
        json={"email": "nobody@example.com", "password": "WrongPassword123!"},
    )
    assert blocked.status_code == 429
    assert int(blocked.headers.get("retry-after", "0")) >= 1


# ----------------------------------------------------------------------------
# Isolamento Estrito Multi-Usuário
# ----------------------------------------------------------------------------
async def test_two_authenticated_users_are_strictly_isolated(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    alice = await register_user_helper(name="Alice", email="alice@example.com")
    bob = await register_user_helper(name="Bob", email="bob@example.com")

    # Alice altera suas preferências e cadastra sua própria API key
    alice_patch = await api_client.patch(
        "/api/user/settings",
        headers=alice["headers"],
        json={
            "ai_provider": "openrouter",
            "ai_style": "micro",
            "theme": "light",
            "custom_api_key": "sk-or-v1-alice-private-key-7788",
        },
    )
    assert alice_patch.status_code == 200

    # Bob continua com suas configurações padrão intocadas e identidade própria
    bob_me = await api_client.get("/api/auth/me", headers=bob["headers"])
    assert bob_me.status_code == 200
    assert bob_me.json()["email"] == "bob@example.com"

    bob_settings = await api_client.get("/api/user/settings", headers=bob["headers"])
    assert bob_settings.status_code == 200
    assert bob_settings.json()["ai_provider"] == "groq"
    assert bob_settings.json()["ai_style"] == "balanced"
    assert bob_settings.json()["theme"] == "dark"
    assert bob_settings.json()["custom_api_key"] is None
    assert bob_settings.json()["has_custom_api_key"] is False
