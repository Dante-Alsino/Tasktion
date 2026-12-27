"""Testes de integração da Feature 'Cronogramar a Semana' (POST /api/ai/weekly-plan + POST /api/tasks/batch)."""

import json

import httpx
import pytest
from httpx import AsyncClient

from app.core.config import Settings
import app.services.ai_service as ai_service

pytestmark = pytest.mark.integration


def _llm_chat_envelope(content: dict | str) -> httpx.Response:
    serialized = content if isinstance(content, str) else json.dumps(content, ensure_ascii=False)
    return httpx.Response(
        200,
        json={"choices": [{"message": {"role": "assistant", "content": serialized}}]},
    )


def _install_mock_llm(monkeypatch: pytest.MonkeyPatch, handler) -> list[httpx.Request]:
    captured: list[httpx.Request] = []
    real_async_client = httpx.AsyncClient

    def _wrapped(req: httpx.Request) -> httpx.Response:
        captured.append(req)
        return handler(req)

    transport = httpx.MockTransport(_wrapped)
    monkeypatch.setattr(
        ai_service.httpx,
        "AsyncClient",
        lambda *, timeout=20.0, **_kw: real_async_client(timeout=timeout, transport=transport),
    )
    monkeypatch.setattr(
        ai_service,
        "get_settings",
        lambda: Settings(_env_file=None, IA_PROVIDER="groq", IA_API_KEY="gsk_test_weekly_key"),
    )
    return captured


async def test_weekly_plan_reads_open_tasks_clarifies_and_persists_batch_atomically(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    alice = await register_user_helper(email="weekly_alice@example.com")
    bob = await register_user_helper(email="weekly_bob@example.com")
    headers = alice["headers"]

    # Cria 1 tarefa já aberta no quadro de Alice (deve ir em existing_open_tasks)
    open_task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Revisar PR do módulo de auth", "difficulty": "Fácil"},
    )
    assert open_task.status_code == 201

    step = {"n": 0}

    def _handler(req: httpx.Request) -> httpx.Response:
        step["n"] += 1
        body = json.loads(req.content.decode("utf-8"))
        system_msg = body["messages"][0]["content"]
        user_payload = json.loads(body["messages"][1]["content"])

        # Anti-prompt-injection: nada do usuário ou das tarefas abertas entra em system
        assert "Revisar PR do módulo de auth" not in system_msg
        assert user_payload["existing_open_tasks"][0]["title"] == "Revisar PR do módulo de auth"

        if step["n"] == 1:
            return _llm_chat_envelope(
                {
                    "status": "clarification_needed",
                    "questions": ["Quantas horas por dia você tem disponíveis nesta semana?"],
                }
            )

        return _llm_chat_envelope(
            {
                "status": "success",
                "week_summary": "Semana organizada em 3 frentes equilibradas sem duplicar seu PR aberto.",
                "cards": [
                    {
                        "suggested_title": "Entregar API de Pagamentos",
                        "summary_description": "Finalizar webhooks e testes até quarta.",
                        "difficulty": "Demorado",
                        "suggested_tags": ["backend", "pagamentos"],
                        "due_date": "2026-12-30",
                        "subtasks": [
                            {"text": "Configurar chave sandbox", "xp_reward": 20, "estimated_minutes": 5},
                            {"text": "Implementar webhook de confirmação", "xp_reward": 50, "estimated_minutes": 30},
                        ],
                    },
                    {
                        "suggested_title": "Estudar Redes para Prova",
                        "summary_description": "Revisão focada em TCP/IP e DNS até sexta.",
                        "difficulty": "Médio",
                        "suggested_tags": ["estudos"],
                        "due_date": "2027-01-01",
                        "subtasks": [
                            {"text": "Ler resumo de camadas OSI", "xp_reward": 20, "estimated_minutes": 5},
                            {"text": "Resolver 10 questões anteriores", "xp_reward": 35, "estimated_minutes": 25},
                        ],
                    },
                    {
                        "suggested_title": "Organizar Finanças Pessoais",
                        "summary_description": "Revisar despesas do mês sem prazo rígido.",
                        "difficulty": "Fácil",
                        "suggested_tags": ["pessoal"],
                        "due_date": None,
                        "subtasks": [
                            {"text": "Exportar extrato bancário", "xp_reward": 15, "estimated_minutes": 5},
                        ],
                    },
                ],
            }
        )

    _install_mock_llm(monkeypatch, _handler)

    # Rodada 1: clarificação
    r_clarify = await api_client.post(
        "/api/ai/weekly-plan",
        headers=headers,
        json={"weekly_goal": "Quero organizar minha semana inteira de estudos e trabalho"},
    )
    assert r_clarify.status_code == 200, r_clarify.text
    assert r_clarify.json()["status"] == "clarification_needed"
    assert r_clarify.json()["existing_open_tasks_count"] == 1

    # Rodada 2: rascunho de 3 cards (ainda NÃO gravados no banco!)
    r_plan = await api_client.post(
        "/api/ai/weekly-plan",
        headers=headers,
        json={
            "weekly_goal": "Finalizar API de pagamentos até quarta, estudar redes até sexta e organizar finanças",
            "clarification_questions": r_clarify.json()["questions"],
            "clarification_context": ["Tenho 3 horas por dia"],
        },
    )
    assert r_plan.status_code == 200, r_plan.text
    plan = r_plan.json()
    assert plan["status"] == "success"
    assert len(plan["cards"]) == 3
    assert plan["cards"][0]["due_date"] is not None
    assert plan["cards"][2]["due_date"] is None

    # Antes de confirmar o batch, o quadro de Alice continua tendo apenas 1 tarefa
    before_batch = (await api_client.get("/api/tasks", headers=headers)).json()
    assert len(before_batch) == 1

    # Confirmação em lote de 2 cards aprovados (simulando que Alice removeu o 3º card na prévia)
    batch_payload = {
        "tasks": [
            {
                "title": card["suggested_title"],
                "description": card["summary_description"],
                "difficulty": card["difficulty"],
                "due_date": card["due_date"],
                "tags": card["suggested_tags"],
                "subtasks": card["subtasks"],
            }
            for card in plan["cards"][:2]
        ]
    }
    r_batch = await api_client.post("/api/tasks/batch", headers=headers, json=batch_payload)
    assert r_batch.status_code == 201, r_batch.text
    created = r_batch.json()
    assert [t["display_code"] for t in created] == ["TSK-002", "TSK-003"]
    assert len(created[0]["subtasks"]) == 2
    assert created[0]["subtasks"][0]["is_quick_win"] is True

    # Quadro de Alice agora tem 3 tarefas; quadro de Bob continua isolado (0 tarefas)
    assert len((await api_client.get("/api/tasks", headers=headers)).json()) == 3
    assert (await api_client.get("/api/tasks", headers=bob["headers"])).json() == []


async def test_weekly_plan_returns_503_when_llm_returns_fewer_than_two_cards(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="weekly_invalid@example.com")
    _install_mock_llm(
        monkeypatch,
        lambda _req: _llm_chat_envelope(
            {
                "status": "success",
                "week_summary": "Apenas um card inválido",
                "cards": [
                    {
                        "suggested_title": "Card único",
                        "difficulty": "Fácil",
                        "subtasks": [{"text": "Passo 1", "xp_reward": 10, "estimated_minutes": 5}],
                    }
                ],
            }
        ),
    )

    res = await api_client.post(
        "/api/ai/weekly-plan",
        headers=auth["headers"],
        json={"weekly_goal": "Planejar todas as entregas da semana de desenvolvimento"},
    )
    assert res.status_code == 503
    assert res.json()["code"] == "AI_UNAVAILABLE"
