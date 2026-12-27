from collections.abc import AsyncIterator, Callable, Coroutine
from typing import TYPE_CHECKING, Any

import pytest

if TYPE_CHECKING:
    from alembic.config import Config
    from httpx import AsyncClient
    from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession


@pytest.fixture(scope="session")
def test_database_url() -> str:
    """URL do banco de testes (`<db>_test`), criado sob demanda no mesmo servidor."""
    from app.core.config import get_settings
    from support import derive_test_url, ensure_database

    url = derive_test_url(get_settings().DATABASE_URL)
    ensure_database(url)
    return url


@pytest.fixture
def alembic_cfg(test_database_url: str) -> "Config":
    from support import make_alembic_config

    return make_alembic_config(test_database_url)


@pytest.fixture
def empty_db(test_database_url: str) -> str:
    """Banco de testes sem nenhuma tabela."""
    from support import reset_schema

    reset_schema(test_database_url)
    return test_database_url


@pytest.fixture
def migrated_db(empty_db: str, alembic_cfg: "Config") -> str:
    """Banco de testes com todas as migrações aplicadas (`alembic upgrade head`)."""
    from alembic import command

    command.upgrade(alembic_cfg, "head")
    return empty_db


@pytest.fixture
async def db_engine(migrated_db: str) -> AsyncIterator["AsyncEngine"]:
    """Engine assíncrono conectado ao banco de testes já migrado."""
    from support import make_engine

    engine = make_engine(migrated_db)
    try:
        yield engine
    finally:
        await engine.dispose()


@pytest.fixture
async def db_session(db_engine: "AsyncEngine") -> AsyncIterator["AsyncSession"]:
    """Sessão SQLAlchemy direta para asserções de estado persistido nos testes."""
    from support import session_factory

    factory = session_factory(db_engine)
    async with factory() as session:
        yield session


@pytest.fixture
async def api_client(db_engine: "AsyncEngine") -> AsyncIterator["AsyncClient"]:
    """Cliente HTTP assíncrono injetando o banco de testes isolado em `get_db`."""
    from httpx import ASGITransport, AsyncClient

    from app.core.database import get_db
    from app.core.rate_limit import rate_limiter
    from app.main import app
    from support import session_factory

    factory = session_factory(db_engine)

    async def _override_get_db() -> AsyncIterator["AsyncSession"]:
        async with factory() as session:
            yield session

    rate_limiter.reset()
    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client
    finally:
        app.dependency_overrides.clear()
        rate_limiter.reset()


@pytest.fixture
def register_user_helper(
    api_client: "AsyncClient",
) -> Callable[..., Coroutine[Any, Any, dict[str, Any]]]:
    """Helper para cadastrar usuários autenticados rapidamente nos testes de integração."""

    async def _register(
        *,
        name: str = "Ada Lovelace",
        email: str = "ada@example.com",
        password: str = "SenhaForte123!",
    ) -> dict[str, Any]:
        res = await api_client.post(
            "/api/auth/register",
            json={"name": name, "email": email, "password": password},
        )
        assert res.status_code == 201, res.text
        body = res.json()
        token = body["access_token"]
        return {
            "user": body["user"],
            "token": token,
            "headers": {"Authorization": f"Bearer {token}"},
        }

    return _register
