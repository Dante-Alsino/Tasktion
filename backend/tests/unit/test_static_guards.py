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


def test_no_legacy_single_user_query_remains() -> None:
    """Fase 2 DoD: nenhuma ocorrência de `select(User).limit(1)` resta no backend."""
    offenders = []
    for path in (BACKEND_DIR / "app").rglob("*.py"):
        content = path.read_text(encoding="utf-8")
        if "select(User).limit(1)" in content:
            offenders.append(str(path.relative_to(BACKEND_DIR)))
    assert not offenders, f"Consulta legada single-user encontrada em: {offenders}"


def test_no_deprecated_fastapi_or_pydantic_v1_constructs() -> None:
    """Fase 2 DoD: zero `@app.on_event` ou `class Config:` nos módulos da aplicação."""
    offenders = []
    for path in (BACKEND_DIR / "app").rglob("*.py"):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.ClassDef) and node.name == "Config":
                offenders.append(f"{path.relative_to(BACKEND_DIR)}:{node.lineno} (class Config)")
            if isinstance(node, ast.Attribute) and node.attr == "on_event":
                offenders.append(f"{path.relative_to(BACKEND_DIR)}:{node.lineno} (on_event)")
    assert not offenders, f"APIs depreciadas encontradas: {offenders}"


def test_each_route_and_service_function_has_at_most_one_commit() -> None:
    """Fase 3 DoD: cada função de rota ou serviço realiza no máximo um único `db.commit()`."""
    offenders = []
    target_dirs = [BACKEND_DIR / "app" / "routers", BACKEND_DIR / "app" / "services"]
    for folder in target_dirs:
        for path in folder.rglob("*.py"):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for node in ast.walk(tree):
                if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    commits = [
                        sub
                        for sub in ast.walk(node)
                        if isinstance(sub, ast.Call)
                        and isinstance(sub.func, ast.Attribute)
                        and sub.func.attr == "commit"
                    ]
                    if len(commits) > 1:
                        offenders.append(
                            f"{path.relative_to(BACKEND_DIR)}::{node.name} ({len(commits)} commits)"
                        )
    assert not offenders, f"Funções com múltiplos commits não atômicos: {offenders}"


def test_alembic_revision_chain_is_linear_and_single_head() -> None:
    """Garante que todas as migrations Alembic formam uma cadeia linear com head único."""
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    script = ScriptDirectory.from_config(cfg)
    assert script.get_heads() == ["0004"]
    assert [rev.revision for rev in script.walk_revisions()] == ["0004", "0003", "0002", "0001"]




