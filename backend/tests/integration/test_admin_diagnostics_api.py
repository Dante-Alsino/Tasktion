"""Testes de integração do Painel Admin de Diagnóstico & Testes (Fase V2.4 — F-01)."""

import pytest
from httpx import AsyncClient

from app.core.config import Settings
import app.core.security as security_mod
import app.services.diagnostics_service as diag_mod

pytestmark = pytest.mark.integration


def _configure_admin_emails(monkeypatch: pytest.MonkeyPatch, emails: list[str]) -> None:
    cfg = Settings(_env_file=None, ADMIN_EMAILS=emails)
    monkeypatch.setattr(security_mod, "get_settings", lambda: cfg)
    monkeypatch.setattr(diag_mod, "get_settings", lambda: cfg)


async def test_non_admin_cannot_spoof_by_name_and_receives_403_on_all_admin_routes(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_admin_emails(monkeypatch, ["dante.real@example.com"])

    # Mesmo cadastrando o nome "Dante", um e-mail fora de ADMIN_EMAILS não ganha is_admin
    impostor = await register_user_helper(
        name="Dante",
        email="outro.usuario@example.com",
    )
    assert impostor["user"]["is_admin"] is False

    me_res = await api_client.get("/api/auth/me", headers=impostor["headers"])
    assert me_res.status_code == 200
    assert me_res.json()["is_admin"] is False

    for method, path in (
        ("GET", "/api/admin/diagnostics/overview"),
        ("POST", "/api/admin/diagnostics/self-check"),
        ("POST", "/api/admin/diagnostics/run-tests"),
        ("GET", "/api/admin/users"),
    ):
        res = await api_client.request(method, path, headers=impostor["headers"])
        assert res.status_code == 403, f"Esperava 403 em {method} {path}, obteve {res.status_code}"


async def test_admin_user_runs_overview_self_check_and_unit_pytest_preserving_real_data(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_admin_emails(monkeypatch, ["dante.admin@example.com"])

    dante = await register_user_helper(
        name="Dante Alsino",
        email="DANTE.ADMIN@EXAMPLE.COM",
    )
    assert dante["user"]["is_admin"] is True
    headers = dante["headers"]

    # Cria uma tarefa real na conta do Dante para provar que os diagnósticos/testes não a afetam
    real_task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Tarefa Real do Dante em Produção",
            "subtasks": [{"text": "Passo importante", "xp_reward": 25}],
        },
    )
    assert real_task.status_code == 201

    # 1. Overview
    ov_res = await api_client.get("/api/admin/diagnostics/overview", headers=headers)
    assert ov_res.status_code == 200, ov_res.text
    ov = ov_res.json()
    assert ov["database_status"] == "connected"
    assert ov["pytest_available"] is True
    assert ov["counts"]["users"] >= 1
    assert ov["counts"]["tasks"] == 1
    assert ov["counts"]["subtasks"] == 1

    # 2. Autodiagnóstico Rápido (sem ping externo)
    sc_res = await api_client.post(
        "/api/admin/diagnostics/self-check",
        headers=headers,
        json={"include_ai_ping": False},
    )
    assert sc_res.status_code == 200, sc_res.text
    sc = sc_res.json()
    assert sc["status"] == "passed"
    assert sc["failed_checks"] == 0
    assert sc["passed_checks"] >= 4

    # 3. Execução real de subprocesso Pytest (escopo 'unit')
    pt_res = await api_client.post(
        "/api/admin/diagnostics/run-tests",
        headers=headers,
        json={"scope": "unit"},
    )
    assert pt_res.status_code == 200, pt_res.text
    pt = pt_res.json()
    assert pt["scope"] == "unit"
    assert pt["status"] == "passed", pt["output_tail"]
    assert pt["total"] >= 60
    assert pt["passed"] == pt["total"]
    assert pt["failed"] == 0
    assert pt["errors"] == 0
    assert len(pt["tests"]) == pt["total"]

    # 4. Tarefa real do Dante permanece 100% intacta
    tasks_after = await api_client.get("/api/tasks", headers=headers)
    assert tasks_after.status_code == 200
    assert [t["title"] for t in tasks_after.json()] == ["Tarefa Real do Dante em Produção"]


async def test_admin_run_tests_handles_concurrent_lock_409_and_unavailable_runner(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_admin_emails(monkeypatch, ["dante.lock@example.com"])
    dante = await register_user_helper(name="Dante", email="dante.lock@example.com")
    headers = dante["headers"]

    # Simula execução já em andamento -> 409 Conflict
    async with diag_mod._PYTEST_RUN_LOCK:
        conflict_res = await api_client.post(
            "/api/admin/diagnostics/run-tests",
            headers=headers,
            json={"scope": "unit"},
        )
        assert conflict_res.status_code == 409

    # Simula imagem runtime de produção sem pytest instalado -> status='unavailable'
    monkeypatch.setattr(diag_mod, "is_pytest_runner_available", lambda: False)
    unavail_res = await api_client.post(
        "/api/admin/diagnostics/run-tests",
        headers=headers,
        json={"scope": "unit"},
    )
    assert unavail_res.status_code == 200
    assert unavail_res.json()["status"] == "unavailable"


async def test_admin_users_list_reset_password_and_delete_cascade(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _configure_admin_emails(monkeypatch, ["dante.manager@example.com"])
    dante = await register_user_helper(name="Dante Admin", email="dante.manager@example.com")
    bob = await register_user_helper(
        name="Bob Silva",
        email="bob.silva@example.com",
        password="SenhaAntiga123!",
    )

    # Bob configura Gemini + chave própria e cria uma tarefa
    bob_key = "AIzaSyBobSecretKey123456789"
    patch_bob = await api_client.patch(
        "/api/user/settings",
        headers=bob["headers"],
        json={
            "ai_provider": "gemini",
            "ai_model": "gemini-2.5-flash",
            "custom_api_key": bob_key,
        },
    )
    assert patch_bob.status_code == 200

    bob_task = await api_client.post(
        "/api/tasks",
        headers=bob["headers"],
        json={"title": "Tarefa do Bob"},
    )
    assert bob_task.status_code == 201

    # 1. Listagem de contas pelo admin: mostra nome, email, provedor e zero segredos
    list_res = await api_client.get("/api/admin/users", headers=dante["headers"])
    assert list_res.status_code == 200, list_res.text
    assert bob_key not in list_res.text
    assert "password_hash" not in list_res.text
    by_email = {item["email"]: item for item in list_res.json()}
    assert set(by_email.keys()) == {"dante.manager@example.com", "bob.silva@example.com"}
    assert by_email["bob.silva@example.com"]["ai_provider"] == "gemini"
    assert by_email["bob.silva@example.com"]["ai_model"] == "gemini-2.5-flash"
    assert by_email["bob.silva@example.com"]["has_custom_api_key"] is True
    assert by_email["bob.silva@example.com"]["tasks_count"] == 1

    # 2. Reset de senha pelo admin
    bob_id = bob["user"]["id"]
    reset_res = await api_client.post(
        f"/api/admin/users/{bob_id}/reset-password",
        headers=dante["headers"],
        json={"new_password": "NovaSenhaForte456!"},
    )
    assert reset_res.status_code == 200, reset_res.text

    old_login = await api_client.post(
        "/api/auth/login",
        json={"email": "bob.silva@example.com", "password": "SenhaAntiga123!"},
    )
    assert old_login.status_code == 401
    new_login = await api_client.post(
        "/api/auth/login",
        json={"email": "bob.silva@example.com", "password": "NovaSenhaForte456!"},
    )
    assert new_login.status_code == 200

    # 3. Bloqueio de autoexclusão do admin logado
    self_del = await api_client.delete(
        f"/api/admin/users/{dante['user']['id']}",
        headers=dante["headers"],
    )
    assert self_del.status_code == 400

    # 4. Exclusão da conta do Bob e cascata de tarefas
    del_bob = await api_client.delete(f"/api/admin/users/{bob_id}", headers=dante["headers"])
    assert del_bob.status_code == 200
    assert del_bob.json()["deleted_email"] == "bob.silva@example.com"

    ov_after = await api_client.get("/api/admin/diagnostics/overview", headers=dante["headers"])
    assert ov_after.status_code == 200
    assert ov_after.json()["counts"]["users"] == 1
    assert ov_after.json()["counts"]["tasks"] == 0
