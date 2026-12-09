"""Utilitários compartilhados pelos testes de integração (banco, Alembic, seed)."""

import asyncio
import uuid
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any, TypeVar

import asyncpg
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, async_sessionmaker
from sqlalchemy.pool import NullPool

from app.core.database import build_engine
from app.models import DailyActivityLog, Subtask, Task, User, UserBadge, UserSettings

BACKEND_DIR = Path(__file__).resolve().parent.parent
EXPECTED_TABLES = {
    "users",
    "user_settings",
    "tasks",
    "subtasks",
    "daily_activity_logs",
    "user_badges",
}

T = TypeVar("T")


def derive_test_url(database_url: str) -> str:
    """URL do banco de testes: mesmo servidor, banco `<nome>_test` (nunca o banco real)."""
    url = make_url(database_url)
    return url.set(database=f"{url.database}_test").render_as_string(hide_password=False)


async def _ensure_database(test_url: str) -> None:
    url = make_url(test_url)
    assert url.database and url.database.endswith("_test"), "Recusando usar banco sem sufixo _test"
    admin_dsn = url.set(drivername="postgresql", database="postgres").render_as_string(
        hide_password=False
    )
    conn = await asyncpg.connect(admin_dsn)
    try:
        exists = await conn.fetchval("SELECT 1 FROM pg_database WHERE datname = $1", url.database)
        if not exists:
            await conn.execute(f'CREATE DATABASE "{url.database}"')
    finally:
        await conn.close()


def ensure_database(test_url: str) -> None:
    asyncio.run(_ensure_database(test_url))


def make_engine(url: str) -> AsyncEngine:
    # NullPool: cada teste/event loop abre e fecha suas próprias conexões.
    return build_engine(url, poolclass=NullPool)


def run_with_engine(url: str, fn: Callable[[AsyncEngine], Any]) -> Any:
    """Executa `await fn(engine)` em um event loop próprio (para testes síncronos)."""

    async def _runner() -> Any:
        engine = make_engine(url)
        try:
            return await fn(engine)
        finally:
            await engine.dispose()

    return asyncio.run(_runner())


def reset_schema(url: str) -> None:
    """Zera o schema `public` do banco de TESTES."""
    assert make_url(url).database.endswith("_test"), "Recusando resetar banco sem sufixo _test"

    async def _reset(engine: AsyncEngine) -> None:
        async with engine.begin() as conn:
            await conn.execute(text("DROP SCHEMA IF EXISTS public CASCADE"))
            await conn.execute(text("CREATE SCHEMA public"))

    run_with_engine(url, _reset)


def make_alembic_config(url: str) -> Config:
    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    # '%' precisa ser escapado: o valor passa pelo ConfigParser.
    cfg.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    return cfg


def list_tables(url: str) -> set[str]:
    async def _list(engine: AsyncEngine) -> set[str]:
        async with engine.connect() as conn:
            result = await conn.execute(
                text("SELECT tablename FROM pg_tables WHERE schemaname = 'public'")
            )
            return {row[0] for row in result}

    return run_with_engine(url, _list)


async def seed_full_graph(session: AsyncSession, *, email: str | None = None) -> dict[str, Any]:
    """Cria um usuário com todos os tipos de dados dependentes. Retorna ids úteis."""
    user = User(
        name="Ada Lovelace",
        email=email or f"{uuid.uuid4().hex[:8]}@example.com",
        password_hash="not-a-real-hash",
    )
    session.add(user)
    await session.flush()

    session.add(UserSettings(user_id=user.id))
    task = Task(user_id=user.id, display_code="TSK-001", title="Organizar a festa")
    session.add(task)
    await session.flush()
    session.add_all(
        [
            Subtask(task_id=task.id, text="Definir convidados", position=0),
            Subtask(task_id=task.id, text="Reservar o espaço", position=1),
        ]
    )
    session.add(DailyActivityLog(user_id=user.id, activity_date=date.today()))
    session.add(UserBadge(user_id=user.id, badge_code="first_step"))
    await session.commit()
    return {"user_id": user.id, "task_id": task.id}


def session_factory(engine: AsyncEngine) -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(engine, expire_on_commit=False)
