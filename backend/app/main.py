"""Ponto de entrada da API Tasktion."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.database import engine
from app.routers import admin, ai, auth, focus, health, subtasks, tasks, users
from app.services.ai_service import AIUnavailableError


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # O schema é criado/atualizado pelo Alembic (entrypoint.sh), nunca no startup.
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title="Tasktion API", lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(AIUnavailableError)
    async def _handle_ai_unavailable(_: Request, exc: AIUnavailableError) -> JSONResponse:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={"code": exc.code, "detail": exc.detail},
        )

    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(users.router)
    app.include_router(tasks.router)
    app.include_router(subtasks.router)
    app.include_router(ai.router)
    app.include_router(focus.router)
    app.include_router(admin.router)
    return app


app = create_app()
