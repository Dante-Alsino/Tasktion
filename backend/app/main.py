"""Ponto de entrada da API Tasktion."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.core.config import Settings, get_settings
from app.core.database import engine
from app.routers import admin, ai, auth, focus, health, subtasks, tasks, users
from app.services.ai_service import AIUnavailableError


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # O schema é criado/atualizado pelo Alembic (entrypoint.sh), nunca no startup.
    yield
    await engine.dispose()


def _mount_frontend_dist(app: FastAPI, dist_dir: Path) -> None:
    """Serve o build SPA (`frontend/dist`) mantendo rotas `/api/*` livres para a API."""
    resolved_dist = dist_dir.resolve()
    index_file = resolved_dist / "index.html"
    if not index_file.is_file():
        return

    @app.get("/", include_in_schema=False)
    async def _serve_spa_root() -> FileResponse:
        return FileResponse(index_file)

    @app.get("/{full_path:path}", include_in_schema=False)
    async def _serve_spa_fallback(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Endpoint não encontrado.",
            )
        candidate = (resolved_dist / full_path).resolve()
        if candidate.is_relative_to(resolved_dist) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(index_file)


def create_app(app_settings: Settings | None = None) -> FastAPI:
    settings = app_settings or get_settings()
    is_prod = settings.ENVIRONMENT == "production"
    app = FastAPI(
        title="Tasktion API",
        lifespan=lifespan,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def _add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        return response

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

    if settings.SERVE_FRONTEND_DIST:
        _mount_frontend_dist(app, Path(settings.FRONTEND_DIST_DIR))

    return app


app = create_app()
