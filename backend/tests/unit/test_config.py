"""Testes unitários da configuração tipada (`app.core.config`)."""

import pytest
from pydantic import ValidationError

from app.core.config import INSECURE_DEV_JWT_SECRET, Settings

pytestmark = pytest.mark.unit

STRONG_SECRET = "x" * 48
SETTINGS_ENV_VARS = [
    "ENVIRONMENT",
    "DATABASE_URL",
    "SQL_ECHO",
    "JWT_SECRET_KEY",
    "JWT_ALGORITHM",
    "JWT_EXPIRE_MINUTES",
    "CORS_ORIGINS",
    "IA_PROVIDER",
    "IA_MODEL",
    "IA_API_KEY",
    "OLLAMA_BASE_URL",
]


@pytest.fixture(autouse=True)
def clean_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """Isola os testes do ambiente do container (docker-compose define várias variáveis)."""
    for name in SETTINGS_ENV_VARS:
        monkeypatch.delenv(name, raising=False)


def make_settings(**overrides) -> Settings:
    return Settings(_env_file=None, **overrides)


def test_sql_echo_is_disabled_by_default() -> None:
    assert make_settings().SQL_ECHO is False


def test_sql_echo_can_be_enabled_via_env(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("SQL_ECHO", "true")
    assert make_settings().SQL_ECHO is True


def test_cors_origins_accept_comma_separated_string(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "http://a.com, http://b.com ,")
    assert make_settings().CORS_ORIGINS == ["http://a.com", "http://b.com"]


def test_default_cors_origins_are_explicit_and_not_wildcard() -> None:
    origins = make_settings().CORS_ORIGINS
    assert origins
    assert "*" not in origins


def test_database_url_requires_async_driver() -> None:
    with pytest.raises(ValidationError, match="postgresql\\+asyncpg"):
        make_settings(DATABASE_URL="postgresql://u:p@localhost/db")


def test_empty_ia_api_key_becomes_none(monkeypatch: pytest.MonkeyPatch) -> None:
    # docker compose repassa variáveis não definidas como string vazia.
    monkeypatch.setenv("IA_API_KEY", "")
    assert make_settings().IA_API_KEY is None


def test_ia_api_key_is_never_leaked_in_repr() -> None:
    settings = make_settings(IA_API_KEY="gsk_super_secret")
    assert "gsk_super_secret" not in repr(settings)
    assert settings.IA_API_KEY.get_secret_value() == "gsk_super_secret"


def test_development_allows_default_dev_secret() -> None:
    settings = make_settings(ENVIRONMENT="development")
    assert settings.JWT_SECRET_KEY == INSECURE_DEV_JWT_SECRET


def test_production_rejects_default_dev_secret() -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        make_settings(ENVIRONMENT="production")


def test_production_rejects_short_secret() -> None:
    with pytest.raises(ValidationError, match="JWT_SECRET_KEY"):
        make_settings(ENVIRONMENT="production", JWT_SECRET_KEY="short")


def test_production_rejects_wildcard_cors() -> None:
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        make_settings(ENVIRONMENT="production", JWT_SECRET_KEY=STRONG_SECRET, CORS_ORIGINS=["*"])


def test_production_accepts_strong_secret_and_explicit_origins() -> None:
    settings = make_settings(
        ENVIRONMENT="production",
        JWT_SECRET_KEY=STRONG_SECRET,
        CORS_ORIGINS=["https://tasktion.example.com"],
    )
    assert settings.ENVIRONMENT == "production"


@pytest.mark.parametrize("provider", ["groq", "openai", "gemini", "openrouter", "ollama"])
def test_all_five_ai_providers_are_accepted(provider: str) -> None:
    assert make_settings(IA_PROVIDER=provider).IA_PROVIDER == provider


def test_unknown_ai_provider_is_rejected() -> None:
    with pytest.raises(ValidationError):
        make_settings(IA_PROVIDER="skynet")


async def test_serve_frontend_dist_serves_spa_assets_and_keeps_api_404(tmp_path) -> None:
    from httpx import ASGITransport, AsyncClient

    from app.main import create_app

    dist_dir = tmp_path / "dist"
    dist_dir.mkdir()
    (dist_dir / "index.html").write_text("<html><body>Tasktion SPA</body></html>", encoding="utf-8")
    (dist_dir / "manifest.webmanifest").write_text('{"name":"Tasktion"}', encoding="utf-8")

    spa_app = create_app(
        make_settings(
            SERVE_FRONTEND_DIST=True,
            FRONTEND_DIST_DIR=str(dist_dir),
        )
    )

    async with AsyncClient(transport=ASGITransport(app=spa_app), base_url="http://test") as client:
        root_res = await client.get("/")
        assert root_res.status_code == 200
        assert "Tasktion SPA" in root_res.text

        spa_route = await client.get("/foco")
        assert spa_route.status_code == 200
        assert "Tasktion SPA" in spa_route.text

        asset_res = await client.get("/manifest.webmanifest")
        assert asset_res.status_code == 200
        assert '"Tasktion"' in asset_res.text

        missing_api = await client.get("/api/rota-inexistente")
        assert missing_api.status_code == 404
        assert missing_api.json()["detail"] == "Endpoint não encontrado."
        assert missing_api.headers["x-content-type-options"] == "nosniff"
        assert missing_api.headers["x-frame-options"] == "DENY"
        assert missing_api.headers["referrer-policy"] == "strict-origin-when-cross-origin"


async def test_production_app_hides_swagger_and_openapi_docs() -> None:
    from httpx import ASGITransport, AsyncClient

    from app.main import create_app

    prod_app = create_app(
        make_settings(
            ENVIRONMENT="production",
            JWT_SECRET_KEY=STRONG_SECRET,
            CORS_ORIGINS=["https://tasktion.example.com"],
        )
    )

    async with AsyncClient(transport=ASGITransport(app=prod_app), base_url="http://test") as client:
        for path in ("/docs", "/redoc", "/openapi.json"):
            res = await client.get(path)
            assert res.status_code == 404
            assert res.headers["x-content-type-options"] == "nosniff"
