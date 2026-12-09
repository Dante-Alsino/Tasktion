"""Engine assíncrono, fábrica de sessões e `Base` declarativa (SQLAlchemy 2.0).

O schema é gerenciado exclusivamente pelo Alembic. Não use `Base.metadata.create_all`.
"""

from collections.abc import AsyncIterator
from datetime import datetime

from sqlalchemy import DateTime, MetaData
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings

# Nomes determinísticos para constraints: migrações estáveis e reversíveis.
NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)
    # Todos os `datetime` são persistidos com fuso horário.
    type_annotation_map = {datetime: DateTime(timezone=True)}


def build_engine(url: str, *, echo: bool = False, **kwargs) -> AsyncEngine:
    """Cria um engine assíncrono. `pool_pre_ping` evita conexões mortas após restart do banco."""
    return create_async_engine(url, echo=echo, pool_pre_ping=True, **kwargs)


_settings = get_settings()
engine: AsyncEngine = build_engine(_settings.DATABASE_URL, echo=_settings.SQL_ECHO)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


async def get_db() -> AsyncIterator[AsyncSession]:
    """Dependência FastAPI. O commit é explícito nas rotas; erros fazem rollback ao fechar."""
    async with SessionLocal() as session:
        yield session
