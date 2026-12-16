"""Jornada E2E completa na API Tasktion 2.0 (Auth -> Multi-IA -> Kanban -> Foco -> Analytics -> Isolamento)."""

import json
from datetime import UTC, datetime, timedelta

import httpx
import pytest
from httpx import AsyncClient

from app.core.config import Settings
import app.services.ai_service as ai_service

pytestmark = pytest.mark.e2e


def _llm_envelope(payload: dict) -> httpx.Response:
    return httpx.Response(
        200,
        json={
            "choices": [
                {
                    "message": {
                        "role": "assistant",
                        "content": json.dumps(payload, ensure_ascii=False),
                    }
                }
            ]
        },
    )


async def test_full_user_journey_end_to_end(
    api_client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Valida a jornada real de um usuário do cadastro até Level Up, Badges e isolamento multi-tenant."""
    # 0. Healthcheck ativo
    health = await api_client.get("/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "database": "connected"}

    # 1. Registro + Login + /api/auth/me
    reg = await api_client.post(
        "/api/auth/register",
        json={
            "name": "Ada Lovelace",
            "email": "ada.e2e@example.com",
            "password": "PasswordSuperSegura123!",
        },
    )
    assert reg.status_code == 201, reg.text

    login = await api_client.post(
        "/api/auth/login",
        json={"email": "ADA.E2E@EXAMPLE.COM", "password": "PasswordSuperSegura123!"},
    )
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}

    me = await api_client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "ada.e2e@example.com"

    # 2. Configuração Multi-IA (Google Gemini com chave própria mascarada) + Teste de Conexão
    captured_requests: list[httpx.Request] = []
    llm_step = {"count": 0}
    real_async_client = httpx.AsyncClient

    def _mock_llm_handler(req: httpx.Request) -> httpx.Response:
        captured_requests.append(req)
        llm_step["count"] += 1
        step = llm_step["count"]

        if step == 1:
            # Ping do /api/ai/test-connection
            return _llm_envelope({"ok": True})
        if step == 2:
            # Rodada 1 do breakdown: objetivo vago -> clarificação
            return _llm_envelope(
                {
                    "status": "clarification_needed",
                    "questions": ["Qual assunto estudar?", "Qual a data da prova?"],
                }
            )
        if step == 3:
            # Rodada 2 do breakdown: plano estruturado limpo com Quick Win
            return _llm_envelope(
                {
                    "status": "success",
                    "suggested_title": "Estudar FastAPI e SQLAlchemy para Prova",
                    "summary_description": "Revisão prática guiada com exercícios até sexta.",
                    "difficulty": "Médio",
                    "suggested_tags": ["estudos", "backend"],
                    "subtasks": [
                        {
                            "text": "Abrir projeto e revisar anotações",
                            "xp_reward": 30,
                            "estimated_minutes": 5,
                        },
                        {
                            "text": "Praticar queries assíncronas",
                            "xp_reward": 40,
                            "estimated_minutes": 20,
                        },
                    ],
                }
            )
        # Step 4: rebuild preservando passo concluído
        return _llm_envelope(
            {
                "status": "success",
                "suggested_title": "Estudar FastAPI e SQLAlchemy para Prova",
                "summary_description": "Plano reestruturado focado em simulado final.",
                "difficulty": "Médio",
                "suggested_tags": ["estudos", "backend"],
                "subtasks": [
                    {
                        "text": "Resolver simulado completo cronometrado",
                        "xp_reward": 120,
                        "estimated_minutes": 30,
                    }
                ],
            }
        )

    transport = httpx.MockTransport(_mock_llm_handler)
    monkeypatch.setattr(
        ai_service.httpx,
        "AsyncClient",
        lambda *, timeout=20.0, **_kw: real_async_client(timeout=timeout, transport=transport),
    )
    monkeypatch.setattr(
        ai_service,
        "get_settings",
        lambda: Settings(_env_file=None, IA_PROVIDER="groq", IA_API_KEY=None),
    )

    settings_res = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={
            "ai_provider": "gemini",
            "ai_model": "gemini-2.5-flash",
            "ai_style": "micro",
            "custom_api_key": "AIzaSyJourneySecretKey9988",
            "daily_xp_goal": 120,
            "pomodoro_minutes": 20,
        },
    )
    assert settings_res.status_code == 200
    assert settings_res.json()["custom_api_key"] == "AIza****9988"
    assert "AIzaSyJourneySecretKey9988" not in settings_res.text

    ping = await api_client.post("/api/ai/test-connection", headers=headers, json={})
    assert ping.status_code == 200
    assert ping.json()["ok"] is True
    assert captured_requests[0].url.host == "generativelanguage.googleapis.com"
    assert captured_requests[0].headers["authorization"] == "Bearer AIzaSyJourneySecretKey9988"

    # 3. Criação com IA + Clarificação limpa (TSK-001)
    r_vague = await api_client.post(
        "/api/ai/breakdown", headers=headers, json={"task_text": "Estudar"}
    )
    assert r_vague.status_code == 200
    assert r_vague.json()["status"] == "clarification_needed"

    r_plan = await api_client.post(
        "/api/ai/breakdown",
        headers=headers,
        json={
            "task_text": "Estudar",
            "clarification_questions": r_vague.json()["questions"],
            "clarification_context": ["FastAPI e SQLAlchemy", "Prova sexta"],
        },
    )
    assert r_plan.status_code == 200
    task_ai = r_plan.json()["task"]
    assert task_ai["display_code"] == "TSK-001"
    assert task_ai["title"] == "Estudar FastAPI e SQLAlchemy para Prova"
    assert task_ai["subtasks"][0]["is_quick_win"] is True

    # 4. Criação Manual com Prazo (TSK-002 atrasada) + Filtros combinados
    past_due = (datetime.now(UTC) - timedelta(hours=6)).isoformat()
    r_manual = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Publicar Release v2.0",
            "difficulty": "Demorado",
            "due_date": past_due,
            "tags": ["deploy", "release"],
            "subtasks": [
                {"text": "Conferir checklist Docker", "xp_reward": 20, "estimated_minutes": 5},
                {"text": "Criar tag de release", "xp_reward": 30, "estimated_minutes": 10},
            ],
        },
    )
    assert r_manual.status_code == 201
    task_manual = r_manual.json()
    assert task_manual["display_code"] == "TSK-002"

    overdue_filtered = await api_client.get(
        "/api/tasks", headers=headers, params={"overdue": True, "tag": "deploy"}
    )
    assert [t["display_code"] for t in overdue_filtered.json()] == ["TSK-002"]

    # 5. Edição inline, reordenação de subtarefas e reordenação de cards
    edited_sub = await api_client.patch(
        f"/api/subtasks/{task_manual['subtasks'][0]['id']}",
        headers=headers,
        json={"text": "Conferir healthcheck e Alembic no Docker"},
    )
    assert edited_sub.status_code == 200
    assert edited_sub.json()["subtask"]["text"] == "Conferir healthcheck e Alembic no Docker"

    reordered_subs = await api_client.post(
        f"/api/tasks/{task_manual['id']}/subtasks/reorder",
        headers=headers,
        json={"subtask_ids": [task_manual["subtasks"][1]["id"], task_manual["subtasks"][0]["id"]]},
    )
    assert reordered_subs.status_code == 200
    assert reordered_subs.json()["subtasks"][0]["id"] == task_manual["subtasks"][1]["id"]

    reordered_board = await api_client.post(
        "/api/tasks/reorder",
        headers=headers,
        json={
            "items": [
                {"id": task_manual["id"], "position": 0, "status": "Em Andamento"},
                {"id": task_ai["id"], "position": 1, "status": "A Fazer"},
            ]
        },
    )
    assert reordered_board.status_code == 200
    assert [t["display_code"] for t in reordered_board.json()] == ["TSK-002", "TSK-001"]

    # 6. Conclui 1º passo da TSK-001 (+30 XP, Quick Win) + Rebuild seguro preservando o passo concluído
    done_quick = await api_client.patch(
        f"/api/subtasks/{task_ai['subtasks'][0]['id']}",
        headers=headers,
        json={"completed": True},
    )
    assert done_quick.status_code == 200
    assert done_quick.json()["parent_task_status"] == "Em Andamento"
    assert done_quick.json()["user_stats"]["total_xp"] == 30

    rebuilt = await api_client.post(
        f"/api/tasks/{task_ai['id']}/rebuild",
        headers=headers,
        json={"feedback": "Trocar por um simulado final", "preserve_completed": True},
    )
    assert rebuilt.status_code == 200
    assert rebuilt.json()["preserved_subtasks_count"] == 1
    rebuilt_subs = rebuilt.json()["task"]["subtasks"]
    assert len(rebuilt_subs) == 2
    assert rebuilt_subs[0]["completed"] is True
    assert rebuilt_subs[1]["completed"] is False

    # 7. Conclusão no Modo Foco (+15% XP: 120 + 18 = 138 XP -> total 168 XP -> Level 2!)
    reco = await api_client.get("/api/focus/recommendation", headers=headers)
    assert reco.status_code == 200
    assert reco.json()["has_recommendation"] is True

    focus_done = await api_client.post(
        f"/api/focus/complete/{rebuilt_subs[1]['id']}", headers=headers
    )
    assert focus_done.status_code == 200
    focus_body = focus_done.json()
    assert focus_body["bonus_xp"] == 18
    assert focus_body["total_xp_awarded"] == 138
    assert focus_body["leveled_up"] is True
    assert focus_body["new_level"] == 2
    assert focus_body["parent_task_status"] == "Concluído"
    assert focus_body["user_stats"]["total_xp"] == 168

    # Verifica Analytics completo (30 dias, 7 dias, metas e badges desbloqueados)
    analytics = (await api_client.get("/api/user/analytics", headers=headers)).json()
    assert len(analytics["last_30_days"]) == 30
    assert len(analytics["last_7_days"]) == 7
    assert analytics["total_focus_sessions"] == 1
    assert analytics["user_stats"]["level"] == 2
    unlocked = {b["code"] for b in analytics["badges"] if b["unlocked"]}
    assert {"first_step", "quick_win_starter", "first_task_completed", "focus_initiate"} <= unlocked

    # 8. Isolamento estrito de um segundo usuário
    bob_reg = await api_client.post(
        "/api/auth/register",
        json={"name": "Bob", "email": "bob.e2e@example.com", "password": "PasswordBob123!"},
    )
    bob_headers = {"Authorization": f"Bearer {bob_reg.json()['access_token']}"}
    assert (await api_client.get("/api/tasks", headers=bob_headers)).json() == []
    assert (await api_client.get(f"/api/tasks/{task_ai['id']}", headers=bob_headers)).status_code == 404
    assert (
        await api_client.post(f"/api/focus/complete/{task_manual['subtasks'][0]['id']}", headers=bob_headers)
    ).status_code == 404
