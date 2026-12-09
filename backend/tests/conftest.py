import pytest
from alembic import command
from alembic.config import Config

from app.core.config import get_settings
from support import derive_test_url, ensure_database, make_alembic_config, reset_schema


@pytest.fixture(scope="session")
def test_database_url() -> str:
    """URL do banco de testes (`<db>_test`), criado sob demanda no mesmo servidor."""
    url = derive_test_url(get_settings().DATABASE_URL)
    ensure_database(url)
    return url


@pytest.fixture
def alembic_cfg(test_database_url: str) -> Config:
    return make_alembic_config(test_database_url)


@pytest.fixture
def empty_db(test_database_url: str) -> str:
    """Banco de testes sem nenhuma tabela."""
    reset_schema(test_database_url)
    return test_database_url


@pytest.fixture
def migrated_db(empty_db: str, alembic_cfg: Config) -> str:
    """Banco de testes com todas as migrações aplicadas (`alembic upgrade head`)."""
    command.upgrade(alembic_cfg, "head")
    return empty_db
