import os
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker
from models import Base

# Fetch the DATABASE_URL from environment variable (provided by docker-compose)
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@db:5432/tasktion")

# Create Async Engine
engine = create_async_engine(DATABASE_URL, echo=True)

# Create a local session factory
async_session = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

async def get_db():
    async with async_session() as session:
        yield session

async def init_db():
    async with engine.begin() as conn:
        # Create all tables (in a production environment, use Alembic instead)
        await conn.run_sync(Base.metadata.create_all)
