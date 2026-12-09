"""Portão da Fase 1: migrações Alembic, integridade referencial (CASCADE) e /health."""

from collections.abc import AsyncIterator

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, inspect, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession
from sqlalchemy.pool import NullPool

from app.core.database import Base, build_engine, get_db
from app.main import app
from app.models import DailyActivityLog, Subtask, Task, User, UserBadge, UserSettings
from support import (
    EXPECTED_TABLES,
    list_tables,
    make_engine,
    run_with_engine,
    seed_full_graph,
    session_factory,
)

pytestmark = pytest.mark.integration


# ----------------------------------------------------------------------------
# Migrações Alembic
# ----------------------------------------------------------------------------
def test_there_is_a_single_migration_head(alembic_cfg: Config) -> None:
    assert len(ScriptDirectory.from_config(alembic_cfg).get_heads()) == 1


def test_upgrade_head_creates_all_six_tables(migrated_db: str) -> None:
    assert list_tables(migrated_db) == EXPECTED_TABLES | {"alembic_version"}


def test_upgrade_downgrade_upgrade_cycle(migrated_db: str, alembic_cfg: Config) -> None:
    command.downgrade(alembic_cfg, "base")
    assert list_tables(migrated_db) == {"alembic_version"}

    command.upgrade(alembic_cfg, "head")
    assert list_tables(migrated_db) == EXPECTED_TABLES | {"alembic_version"}


def test_upgrade_is_idempotent(migrated_db: str, alembic_cfg: Config) -> None:
    command.upgrade(alembic_cfg, "head")  # segunda execução: nada a fazer, sem erro
    assert list_tables(migrated_db) == EXPECTED_TABLES | {"alembic_version"}


def test_models_and_migrations_have_no_drift(migrated_db: str) -> None:
    """Se alguém alterar um model sem gerar migration, este teste falha."""

    async def _diff(engine: AsyncEngine) -> list:
        async with engine.connect() as conn:

            def _compare(sync_conn) -> list:
                ctx = MigrationContext.configure(sync_conn, opts={"compare_type": True})
                return compare_metadata(ctx, Base.metadata)

            return await conn.run_sync(_compare)

    assert run_with_engine(migrated_db, _diff) == []


def test_every_foreign_key_cascades_on_delete(migrated_db: str) -> None:
    async def _fks(engine: AsyncEngine) -> dict[str, list[dict]]:
        async with engine.connect() as conn:

            def _inspect(sync_conn) -> dict[str, list[dict]]:
                inspector = inspect(sync_conn)
                return {t: inspector.get_foreign_keys(t) for t in EXPECTED_TABLES}

            return await conn.run_sync(_inspect)

    fks_by_table = run_with_engine(migrated_db, _fks)
    all_fks = [fk for fks in fks_by_table.values() for fk in fks]
    # user_settings, tasks, daily_activity_logs, user_badges -> users; subtasks -> tasks
    assert len(all_fks) == 5
    assert all(fk["options"].get("ondelete") == "CASCADE" for fk in all_fks)


def test_expected_indexes_and_unique_constraints_exist(migrated_db: str) -> None:
    async def _collect(engine: AsyncEngine) -> tuple[set[str], set[str]]:
        async with engine.connect() as conn:

            def _inspect(sync_conn) -> tuple[set[str], set[str]]:
                inspector = inspect(sync_conn)
                indexes, uniques = set(), set()
                for table in EXPECTED_TABLES:
                    indexes |= {i["name"] for i in inspector.get_indexes(table)}
                    uniques |= {u["name"] for u in inspector.get_unique_constraints(table)}
                return indexes, uniques

            return await conn.run_sync(_inspect)

    indexes, uniques = run_with_engine(migrated_db, _collect)
    assert {"ix_tasks_user_status_position", "ix_tasks_user_due_date"} <= indexes
    assert "ix_subtasks_task_position" in indexes
    assert {
        "uq_users_email",
        "uq_tasks_user_id_display_code",
        "uq_daily_activity_logs_user_id_activity_date",
        "uq_user_badges_user_id_badge_code",
    } <= uniques


def test_legacy_schema_is_rejected_with_actionable_message(
    empty_db: str, alembic_cfg: Config
) -> None:
    async def _create_legacy(engine: AsyncEngine) -> None:
        async with engine.begin() as conn:
            await conn.execute(text("CREATE TABLE users (id SERIAL PRIMARY KEY, xp INT)"))

    run_with_engine(empty_db, _create_legacy)

    with pytest.raises(RuntimeError, match="Schema legado detectado") as exc_info:
        command.upgrade(alembic_cfg, "head")
    assert "docker compose down -v" in str(exc_info.value)
    # A migração é transacional: nada foi alterado além da tabela legada pré-existente.
    assert list_tables(empty_db) == {"users"}


# ----------------------------------------------------------------------------
# Integridade referencial e constraints (comportamento real no PostgreSQL)
# ----------------------------------------------------------------------------
async def _count_all(session: AsyncSession) -> dict[str, int]:
    counts = {}
    for model in (User, UserSettings, Task, Subtask, DailyActivityLog, UserBadge):
        counts[model.__tablename__] = await session.scalar(select(func.count()).select_from(model))
    return counts


def test_deleting_a_user_cascades_to_every_child_table(migrated_db: str) -> None:
    async def _scenario(engine: AsyncEngine) -> tuple[dict, dict]:
        async with session_factory(engine)() as session:
            await seed_full_graph(session)
            before = await _count_all(session)
            # Core DELETE: ignora o cascade do ORM e exercita o ON DELETE CASCADE do banco.
            await session.execute(User.__table__.delete())
            await session.commit()
            after = await _count_all(session)
        return before, after

    before, after = run_with_engine(migrated_db, _scenario)
    assert before == {
        "users": 1,
        "user_settings": 1,
        "tasks": 1,
        "subtasks": 2,
        "daily_activity_logs": 1,
        "user_badges": 1,
    }
    assert after == dict.fromkeys(before, 0)


def test_deleting_a_task_cascades_to_its_subtasks_only(migrated_db: str) -> None:
    async def _scenario(engine: AsyncEngine) -> dict[str, int]:
        async with session_factory(engine)() as session:
            await seed_full_graph(session)
            await session.execute(Task.__table__.delete())
            await session.commit()
            return await _count_all(session)

    after = run_with_engine(migrated_db, _scenario)
    assert after["tasks"] == 0
    assert after["subtasks"] == 0
    assert after["users"] == 1  # o usuário permanece


def test_orm_delete_of_user_also_removes_children(migrated_db: str) -> None:
    """O caminho ORM (`session.delete`) com passive_deletes deve ter o mesmo efeito."""

    async def _scenario(engine: AsyncEngine) -> dict[str, int]:
        async with session_factory(engine)() as session:
            ids = await seed_full_graph(session)
            user = await session.get(User, ids["user_id"])
            await session.delete(user)
            await session.commit()
            return await _count_all(session)

    assert set(run_with_engine(migrated_db, _scenario).values()) == {0}


def _expect_integrity_error(url: str, mutate) -> None:
    async def _scenario(engine: AsyncEngine) -> None:
        async with session_factory(engine)() as session:
            await mutate(session)
            await session.commit()

    with pytest.raises(IntegrityError):
        run_with_engine(url, _scenario)


def _new_user(email: str = "a@example.com", **kwargs) -> User:
    return User(name="A", email=email, password_hash="h", **kwargs)


def test_db_rejects_negative_total_xp(migrated_db: str) -> None:
    async def mutate(session: AsyncSession) -> None:
        session.add(_new_user(total_xp=-1))

    _expect_integrity_error(migrated_db, mutate)


def test_db_rejects_duplicate_email(migrated_db: str) -> None:
    async def mutate(session: AsyncSession) -> None:
        session.add_all([_new_user("dup@example.com"), _new_user("dup@example.com")])

    _expect_integrity_error(migrated_db, mutate)


def test_db_rejects_invalid_task_status_and_difficulty(migrated_db: str) -> None:
    for field, value in (("status", "Arquivado"), ("difficulty", "Impossível")):

        async def mutate(session: AsyncSession, field=field, value=value) -> None:
            user = _new_user(f"{field}@example.com")
            session.add(user)
            await session.flush()
            session.add(Task(user_id=user.id, display_code="TSK-001", title="x", **{field: value}))

        _expect_integrity_error(migrated_db, mutate)


def test_display_code_is_unique_per_user_not_globally(migrated_db: str) -> None:
    async def _two_users_same_code(engine: AsyncEngine) -> int:
        async with session_factory(engine)() as session:
            for email in ("u1@example.com", "u2@example.com"):
                user = _new_user(email)
                session.add(user)
                await session.flush()
                session.add(Task(user_id=user.id, display_code="TSK-001", title="x"))
            await session.commit()
            return await session.scalar(select(func.count()).select_from(Task))

    assert run_with_engine(migrated_db, _two_users_same_code) == 2

    async def mutate(session: AsyncSession) -> None:
        user = await session.scalar(select(User).where(User.email == "u1@example.com"))
        session.add(Task(user_id=user.id, display_code="TSK-001", title="duplicada"))

    _expect_integrity_error(migrated_db, mutate)


def test_badge_cannot_be_unlocked_twice(migrated_db: str) -> None:
    async def mutate(session: AsyncSession) -> None:
        user = _new_user("badge@example.com")
        session.add(user)
        await session.flush()
        session.add_all(
            [
                UserBadge(user_id=user.id, badge_code="first_step"),
                UserBadge(user_id=user.id, badge_code="first_step"),
            ]
        )

    _expect_integrity_error(migrated_db, mutate)


def test_server_defaults_are_applied(migrated_db: str) -> None:
    async def _scenario(engine: AsyncEngine) -> tuple[User, UserSettings, Task, Subtask]:
        async with session_factory(engine)() as session:
            ids = await seed_full_graph(session)
            user = await session.get(User, ids["user_id"])
            settings = await session.get(UserSettings, ids["user_id"])
            task = await session.get(Task, ids["task_id"])
            subtask = await session.scalar(select(Subtask).limit(1))
            return user, settings, task, subtask

    user, settings, task, subtask = run_with_engine(migrated_db, _scenario)
    assert (user.total_xp, user.streak, user.record_streak, user.task_seq_counter) == (0, 0, 0, 0)
    assert user.last_activity_date is None
    assert (settings.ai_provider, settings.ai_style, settings.theme) == ("groq", "balanced", "dark")
    assert (settings.daily_xp_goal, settings.pomodoro_minutes) == (100, 25)
    assert (task.status, task.difficulty, task.tags) == ("A Fazer", "Médio", [])
    assert task.created_at is not None and task.updated_at is not None
    assert (subtask.completed, subtask.xp_reward, subtask.estimated_minutes) == (False, 10, None)


# ----------------------------------------------------------------------------
# GET /health
# ----------------------------------------------------------------------------
@pytest.fixture
async def client(test_database_url: str) -> AsyncIterator[AsyncClient]:
    engine = make_engine(test_database_url)
    factory = session_factory(engine)

    async def _override_get_db() -> AsyncIterator[AsyncSession]:
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c
    app.dependency_overrides.clear()
    await engine.dispose()


async def test_health_reports_ok_when_database_is_reachable(client: AsyncClient) -> None:
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


async def test_health_reports_503_when_database_is_down() -> None:
    dead_engine = build_engine(
        "postgresql+asyncpg://u:p@127.0.0.1:1/none",  # porta fechada: conexão recusada
        poolclass=NullPool,
        connect_args={"timeout": 2},
    )
    factory = session_factory(dead_engine)

    async def _override_get_db() -> AsyncIterator[AsyncSession]:
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
            response = await c.get("/health")
    finally:
        app.dependency_overrides.clear()
        await dead_engine.dispose()

    assert response.status_code == 503
    assert response.json() == {"status": "degraded", "database": "unavailable"}


async def test_cors_allows_configured_origin_and_blocks_others(client: AsyncClient) -> None:
    allowed = await client.get("/health", headers={"Origin": "http://localhost:5173"})
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"

    blocked = await client.get("/health", headers={"Origin": "http://evil.example.com"})
    assert "access-control-allow-origin" not in blocked.headers
