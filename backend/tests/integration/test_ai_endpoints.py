"""Portão da Fase 4: endpoints de IA, clarificação limpa, rebuild seguro, 5 provedores e 503."""

import json
from collections.abc import Callable

import httpx
import pytest
from httpx import AsyncClient

from app.core.config import Settings
import app.services.ai_service as ai_service

pytestmark = pytest.mark.integration


def _install_mock_llm(
    monkeypatch: pytest.MonkeyPatch,
    handler: Callable[[httpx.Request], httpx.Response],
    *,
    fallback_env_key: str | None = "gsk_env_test_key_123456",
) -> list[httpx.Request]:
    """Intercepta o `httpx.AsyncClient` dentro de `ai_service` com `MockTransport` real."""
    captured: list[httpx.Request] = []
    real_async_client = httpx.AsyncClient

    def _recording_handler(request: httpx.Request) -> httpx.Response:
        captured.append(request)
        return handler(request)

    transport = httpx.MockTransport(_recording_handler)

    def _patched_client(*, timeout: float = 20.0, **_kwargs) -> httpx.AsyncClient:
        return real_async_client(timeout=timeout, transport=transport)

    test_settings = Settings(
        _env_file=None,
        IA_PROVIDER="groq",
        IA_MODEL="openai/gpt-oss-20b",
        IA_API_KEY=fallback_env_key,
        OLLAMA_BASE_URL="http://ollama.local:11434/v1",
    )
    monkeypatch.setattr(ai_service.httpx, "AsyncClient", _patched_client)
    monkeypatch.setattr(ai_service, "get_settings", lambda: test_settings)
    return captured


def _llm_chat_envelope(payload: dict | str) -> httpx.Response:
    content = payload if isinstance(payload, str) else json.dumps(payload, ensure_ascii=False)
    return httpx.Response(
        200,
        json={"choices": [{"message": {"role": "assistant", "content": content}}]},
    )


# ----------------------------------------------------------------------------
# 1. Clarificação em 2 etapas -> Título limpo, descrição rica e Quick Wins
# ----------------------------------------------------------------------------
async def test_clarification_flow_saves_clean_title_and_quick_wins(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="clarify@example.com")
    headers = auth["headers"]

    call_count = 0

    def _handler(req: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        body = json.loads(req.content.decode("utf-8"))
        # Garantia anti-prompt-injection em runtime: input do usuário jamais entra em system
        assert "Python FastAPI" not in body["messages"][0]["content"]

        if call_count == 1:
            return _llm_chat_envelope(
                {
                    "status": "clarification_needed",
                    "questions": ["Qual assunto você vai estudar?", "Qual o objetivo/prazo?"],
                }
            )
        return _llm_chat_envelope(
            {
                "status": "success",
                "suggested_title": "Estudar Python e FastAPI para Prova",
                "summary_description": "Plano focado em revisão prática de rotas e Pydantic até sexta-feira.",
                "difficulty": "Médio",
                "suggested_tags": ["#estudos", "python", "fastapi"],
                "subtasks": [
                    {
                        "text": "Separar material e abrir ambiente FastAPI",
                        "xp_reward": 15,
                        "estimated_minutes": 5,
                    },
                    {
                        "text": "Implementar mini-API de treino com validação Pydantic",
                        "xp_reward": 35,
                        "estimated_minutes": 25,
                    },
                    {
                        "text": "Resolver simulado prático para a prova de sexta",
                        "xp_reward": 30,
                        "estimated_minutes": 30,
                    },
                ],
            }
        )

    captured = _install_mock_llm(monkeypatch, _handler)

    # Rodada 1: objetivo vago -> retorna perguntas sem gravar tarefa no banco
    r1 = await api_client.post(
        "/api/ai/breakdown",
        headers=headers,
        json={"task_text": "Estudar"},
    )
    assert r1.status_code == 200
    assert r1.json()["status"] == "clarification_needed"
    assert len(r1.json()["questions"]) == 2
    assert r1.json()["task"] is None

    tasks_after_r1 = await api_client.get("/api/tasks", headers=headers)
    assert tasks_after_r1.json() == []

    # Rodada 2: envia contexto estruturado -> grava Task.title limpo e Quick Wins
    r2 = await api_client.post(
        "/api/ai/breakdown",
        headers=headers,
        json={
            "task_text": "Estudar",
            "clarification_questions": r1.json()["questions"],
            "clarification_context": ["Python FastAPI", "Prova sexta"],
        },
    )
    assert r2.status_code == 200
    r2_body = r2.json()
    assert r2_body["status"] == "success"
    saved_task = r2_body["task"]

    assert saved_task["display_code"] == "TSK-001"
    assert saved_task["title"] == "Estudar Python e FastAPI para Prova"
    assert "Objetivo inicial:" not in saved_task["title"]
    assert "sexta-feira" in saved_task["description"]
    assert saved_task["tags"] == ["estudos", "python", "fastapi"]
    assert len(saved_task["subtasks"]) == 3
    assert saved_task["subtasks"][0]["estimated_minutes"] == 5
    assert saved_task["subtasks"][0]["is_quick_win"] is True
    assert saved_task["subtasks"][1]["is_quick_win"] is False
    assert len(captured) == 2


# ----------------------------------------------------------------------------
# 2. Rebuild Seguro: preserva subtarefas concluídas e XP intacto
# ----------------------------------------------------------------------------
async def test_rebuild_preserves_completed_subtasks_and_xp(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="rebuild@example.com")
    headers = auth["headers"]

    # Cria tarefa com 4 subtarefas e conclui 2 delas (+25 + +30 = 55 XP)
    created = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Lançar Landing Page",
            "difficulty": "Médio",
            "subtasks": [
                {"text": "Definir paleta de cores", "xp_reward": 25, "estimated_minutes": 10},
                {"text": "Escrever copy principal", "xp_reward": 30, "estimated_minutes": 20},
                {"text": "Criar formulário complexo", "xp_reward": 20, "estimated_minutes": 25},
                {"text": "Configurar analytics pesado", "xp_reward": 20, "estimated_minutes": 30},
            ],
        },
    )
    task = created.json()
    task_id = task["id"]
    comp_ids = [task["subtasks"][0]["id"], task["subtasks"][1]["id"]]

    for cid in comp_ids:
        res = await api_client.patch(
            f"/api/subtasks/{cid}", headers=headers, json={"completed": True}
        )
        assert res.status_code == 200

    stats_before = (await api_client.get("/api/user/stats", headers=headers)).json()
    assert stats_before["total_xp"] == 55

    def _rebuild_handler(req: httpx.Request) -> httpx.Response:
        body = json.loads(req.content.decode("utf-8"))
        user_msg = json.loads(body["messages"][1]["content"])
        assert user_msg["already_completed_steps"] == [
            "Definir paleta de cores",
            "Escrever copy principal",
        ]
        return _llm_chat_envelope(
            {
                "status": "success",
                "suggested_title": "Lançar Landing Page",
                "summary_description": "Versão enxuta focada em publicação rápida.",
                "difficulty": "Fácil",
                "suggested_tags": ["frontend", "deploy"],
                "subtasks": [
                    {"text": "Adicionar botão CTA direto para WhatsApp", "xp_reward": 15, "estimated_minutes": 5},
                    {"text": "Publicar na Vercel", "xp_reward": 20, "estimated_minutes": 10},
                ],
            }
        )

    _install_mock_llm(monkeypatch, _rebuild_handler)

    rebuilt = await api_client.post(
        f"/api/tasks/{task_id}/rebuild",
        headers=headers,
        json={"feedback": "Simplifique o restante para publicar hoje", "preserve_completed": True},
    )
    assert rebuilt.status_code == 200, rebuilt.text
    rebuilt_body = rebuilt.json()
    assert rebuilt_body["preserved_subtasks_count"] == 2

    updated_task = rebuilt_body["task"]
    assert updated_task["status"] == "Em Andamento"  # 2 concluídas + 2 novas pendentes
    assert len(updated_task["subtasks"]) == 4
    assert [s["id"] for s in updated_task["subtasks"][:2]] == comp_ids
    assert all(s["completed"] is True for s in updated_task["subtasks"][:2])
    assert all(s["completed"] is False for s in updated_task["subtasks"][2:])
    assert [s["text"] for s in updated_task["subtasks"][2:]] == [
        "Adicionar botão CTA direto para WhatsApp",
        "Publicar na Vercel",
    ]

    # XP do usuário permanece 100% intacto
    stats_after = (await api_client.get("/api/user/stats", headers=headers)).json()
    assert stats_after["total_xp"] == 55


# ----------------------------------------------------------------------------
# 3. Resiliência a Falhas Externas -> sempre 503 AI_UNAVAILABLE, nunca 500
# ----------------------------------------------------------------------------
async def test_ai_failures_return_clean_503_ai_unavailable(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="resilience@example.com")
    headers = auth["headers"]

    # Cenário A: JSON truncado/malformado
    _install_mock_llm(monkeypatch, lambda _req: _llm_chat_envelope('{"status": "success", "subtasks": ['))
    r_malformed = await api_client.post(
        "/api/ai/breakdown", headers=headers, json={"task_text": "Criar app"}
    )
    assert r_malformed.status_code == 503
    assert r_malformed.json()["code"] == "AI_UNAVAILABLE"

    # Cenário B: Campo obrigatório xp_reward ausente na resposta do LLM
    _install_mock_llm(
        monkeypatch,
        lambda _req: _llm_chat_envelope(
            {
                "status": "success",
                "suggested_title": "Criar app",
                "difficulty": "Fácil",
                "subtasks": [{"text": "Passo sem XP", "estimated_minutes": 5}],
            }
        ),
    )
    r_missing_field = await api_client.post(
        "/api/ai/breakdown", headers=headers, json={"task_text": "Criar app"}
    )
    assert r_missing_field.status_code == 503
    assert r_missing_field.json()["code"] == "AI_UNAVAILABLE"

    # Cenário C: Timeout de rede (httpx.ReadTimeout)
    def _timeout_handler(req: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("Upstream LLM timed out", request=req)

    _install_mock_llm(monkeypatch, _timeout_handler)
    r_timeout = await api_client.post(
        "/api/ai/breakdown", headers=headers, json={"task_text": "Criar app"}
    )
    assert r_timeout.status_code == 503
    assert r_timeout.json()["code"] == "AI_UNAVAILABLE"

    # Cenário D: Chave ausente em provedor de nuvem -> 503 imediato
    _install_mock_llm(monkeypatch, lambda _req: _llm_chat_envelope({"ok": True}), fallback_env_key=None)
    r_no_key = await api_client.post(
        "/api/ai/breakdown", headers=headers, json={"task_text": "Criar app"}
    )
    assert r_no_key.status_code == 503
    assert r_no_key.json()["code"] == "AI_UNAVAILABLE"


# ----------------------------------------------------------------------------
# 4. Roteamento End-to-End dos 5 Provedores (Groq, OpenAI, Gemini, OpenRouter, Ollama)
# ----------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("provider", "model", "api_key", "expected_host"),
    [
        ("groq", "openai/gpt-oss-20b", "gsk_custom_groq_key_1111", "api.groq.com"),
        ("openai", "gpt-4o-mini", "sk-proj-custom_openai_key_2222", "api.openai.com"),
        (
            "gemini",
            "gemini-2.5-flash",
            "AIzaSyCustomGeminiKey_3333",
            "generativelanguage.googleapis.com",
        ),
        ("openrouter", "openai/gpt-4o-mini", "sk-or-v1-custom_key_4444", "openrouter.ai"),
        ("ollama", "llama3.2", "", "ollama.local"),
    ],
)
async def test_five_providers_end_to_end_settings_and_test_connection(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
    provider: str,
    model: str,
    api_key: str,
    expected_host: str,
) -> None:
    auth = await register_user_helper(email=f"provider_{provider}@example.com")
    headers = auth["headers"]

    captured = _install_mock_llm(
        monkeypatch,
        lambda _req: _llm_chat_envelope({"ok": True}),
        fallback_env_key=None,
    )

    # Salva provedor, modelo e chave própria do usuário em /api/user/settings
    patch_settings = await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={
            "ai_provider": provider,
            "ai_model": model,
            "custom_api_key": api_key,
        },
    )
    assert patch_settings.status_code == 200, patch_settings.text
    if api_key:
        assert api_key not in patch_settings.text
        assert "****" in patch_settings.json()["custom_api_key"]

    # Valida /api/ai/test-connection roteando para o host e header exatos
    ping = await api_client.post("/api/ai/test-connection", headers=headers, json={})
    assert ping.status_code == 200, ping.text
    assert ping.json()["ok"] is True
    assert ping.json()["provider"] == provider
    assert ping.json()["model"] == model

    assert len(captured) == 1
    sent_req = captured[0]
    assert sent_req.url.host == expected_host
    if api_key:
        assert sent_req.headers["authorization"] == f"Bearer {api_key}"
    else:
        assert "authorization" not in sent_req.headers


async def test_rebuild_enforces_multi_tenant_404_before_calling_ai(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    alice = await register_user_helper(email="alice_ai@example.com")
    bob = await register_user_helper(email="bob_ai@example.com")

    task_alice = await api_client.post(
        "/api/tasks",
        headers=alice["headers"],
        json={"title": "Projeto Privado da Alice"},
    )
    task_id = task_alice.json()["id"]

    captured = _install_mock_llm(monkeypatch, lambda _req: _llm_chat_envelope({"ok": True}))

    bob_attempt = await api_client.post(
        f"/api/tasks/{task_id}/rebuild",
        headers=bob["headers"],
        json={"feedback": "Tentar alterar"},
    )
    assert bob_attempt.status_code == 404
    assert captured == []  # Nenhuma chamada externa de IA é disparada
