"""Configuração tipada da aplicação, carregada de variáveis de ambiente / `.env`."""

from functools import lru_cache
from typing import Annotated, Literal

from pydantic import SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

# Valor usado apenas em desenvolvimento. É rejeitado quando ENVIRONMENT=production.
INSECURE_DEV_JWT_SECRET = "dev-only-insecure-secret-change-me-before-production"
MIN_JWT_SECRET_LENGTH = 32


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # `.env` local (rodando em backend/) ou na raiz do repositório.
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        # O .env da raiz também carrega POSTGRES_* e VITE_*, que não pertencem ao backend.
        extra="ignore",
    )

    ENVIRONMENT: Literal["development", "test", "production"] = "development"

    # --- Banco de dados ---
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@db:5432/tasktion"
    SQL_ECHO: bool = False

    # --- Segurança / JWT (usado a partir da Fase 2) ---
    JWT_SECRET_KEY: str = INSECURE_DEV_JWT_SECRET
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7
    # Chave dedicada para cifrar segredos em repouso (ex.: custom_api_key). Se omitida, deriva de JWT_SECRET_KEY.
    ENCRYPTION_KEY: SecretStr | None = None
    # Rate limiting em memória nas rotas sensíveis (/api/auth/* e /api/ai/*).
    RATE_LIMIT_ENABLED: bool = True

    # --- CORS ---
    # `NoDecode` evita o parse JSON automático e permite a forma "a,b,c" no .env.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # --- Administração / Diagnóstico (Fase V2.4 — F-01) ---
    # Lista de e-mails com acesso ao Painel Admin de Diagnóstico & Testes (separados por vírgula).
    ADMIN_EMAILS: Annotated[list[str], NoDecode] = []

    # --- IA (usado a partir da Fase 4) ---
    IA_PROVIDER: Literal["groq", "openai", "gemini", "openrouter", "ollama"] = "groq"
    IA_MODEL: str = "openai/gpt-oss-20b"
    IA_API_KEY: SecretStr | None = None
    OLLAMA_BASE_URL: str = "http://host.docker.internal:11434/v1"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_cors_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("ADMIN_EMAILS", mode="before")
    @classmethod
    def _normalize_admin_emails(cls, value: object) -> object:
        if isinstance(value, str):
            return [email.strip().lower() for email in value.split(",") if email.strip()]
        if isinstance(value, (list, tuple, set)):
            return [str(email).strip().lower() for email in value if str(email).strip()]
        return []

    @field_validator("IA_API_KEY", "ENCRYPTION_KEY", mode="before")
    @classmethod
    def _empty_api_key_is_none(cls, value: object) -> object:
        # docker compose repassa variáveis não definidas como string vazia.
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("DATABASE_URL")
    @classmethod
    def _require_asyncpg_driver(cls, value: str) -> str:
        if not value.startswith("postgresql+asyncpg://"):
            raise ValueError(
                "DATABASE_URL deve usar o driver assíncrono: 'postgresql+asyncpg://...'"
            )
        return value

    @model_validator(mode="after")
    def _validate_production_secrets(self) -> "Settings":
        if self.ENVIRONMENT == "production":
            if (
                self.JWT_SECRET_KEY == INSECURE_DEV_JWT_SECRET
                or len(self.JWT_SECRET_KEY) < MIN_JWT_SECRET_LENGTH
            ):
                raise ValueError(
                    "JWT_SECRET_KEY inseguro: defina um segredo aleatório com pelo menos "
                    f"{MIN_JWT_SECRET_LENGTH} caracteres quando ENVIRONMENT=production."
                )
            if "*" in self.CORS_ORIGINS:
                raise ValueError("CORS_ORIGINS não pode conter '*' em produção.")
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
