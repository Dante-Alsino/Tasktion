"""Guardas estáticas: regras de arquitetura da Fase 1 verificadas via AST."""

import ast
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

BACKEND_DIR = Path(__file__).resolve().parent.parent.parent
SOURCE_DIRS = [BACKEND_DIR / "app", BACKEND_DIR / "alembic"]


def _python_files() -> list[Path]:
    return [path for root in SOURCE_DIRS for path in root.rglob("*.py")]


def test_source_files_were_found() -> None:
    # Evita que as guardas abaixo passem "no vazio" se os caminhos mudarem.
    assert len(_python_files()) >= 10


def test_schema_is_never_created_outside_alembic() -> None:
    """`Base.metadata.create_all` foi removido em favor das migrações Alembic."""
    offenders = []
    for path in _python_files():
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Attribute) and node.attr == "create_all":
                offenders.append(f"{path.relative_to(BACKEND_DIR)}:{node.lineno}")
    assert not offenders, f"create_all encontrado em: {offenders}"


def test_cors_wildcard_is_not_hardcoded() -> None:
    main_source = (BACKEND_DIR / "app" / "main.py").read_text(encoding="utf-8")
    assert 'allow_origins=["*"]' not in main_source
    assert "settings.CORS_ORIGINS" in main_source

