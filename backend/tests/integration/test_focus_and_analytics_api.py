"""Portão da Fase 7 (Backend): Modo Foco (+15% XP, focus_sessions) e Analytics 7/30 dias + badges."""

from datetime import UTC, date, datetime, timedelta

import pytest
from httpx import AsyncClient

pytestmark = pytest.mark.integration


async def test_focus_complete_awards_15_percent_bonus_and_increments_focus_sessions(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="focus_bonus@example.com")
    headers = auth["headers"]

    created = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Estudar Arquitetura Limpa",
            "subtasks": [
                {"text": "Ler capítulo de casos de uso", "xp_reward": 20, "estimated_minutes": 15},
                {"text": "Refatorar camada de domínio", "xp_reward": 100, "estimated_minutes": 30},
            ],
        },
    )
    assert created.status_code == 201
    subs = created.json()["subtasks"]

    # Passo 1: base 20 XP + 15% (3 XP) = 23 XP
    r1 = await api_client.post(f"/api/focus/complete/{subs[0]['id']}", headers=headers)
    assert r1.status_code == 200, r1.text
    body1 = r1.json()
    assert body1["base_xp"] == 20
    assert body1["bonus_xp"] == 3
    assert body1["total_xp_awarded"] == 23
    assert body1["parent_task_status"] == "Em Andamento"
    assert body1["user_stats"]["total_xp"] == 23
    assert body1["user_stats"]["focus_sessions_today"] == 1
    assert "focus_initiate" in {b["code"] for b in body1["newly_unlocked_badges"]}

    # Repetir conclusão focada na mesma subtarefa já concluída deve falhar com 409 (anti-farm)
    dup = await api_client.post(f"/api/focus/complete/{subs[0]['id']}", headers=headers)
    assert dup.status_code == 409

    # Passo 2: base 100 XP + 15% (15 XP) = 115 XP -> total 138 XP e tarefa Concluída
    r2 = await api_client.post(f"/api/focus/complete/{subs[1]['id']}", headers=headers)
    assert r2.status_code == 200
    body2 = r2.json()
    assert body2["bonus_xp"] == 15
    assert body2["total_xp_awarded"] == 115
    assert body2["parent_task_status"] == "Concluído"
    assert body2["user_stats"]["total_xp"] == 138
    assert body2["user_stats"]["focus_sessions_today"] == 2


async def test_focus_complete_enforces_multi_tenant_404(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    alice = await register_user_helper(email="alice_focus@example.com")
    bob = await register_user_helper(email="bob_focus@example.com")

    task = await api_client.post(
        "/api/tasks",
        headers=alice["headers"],
        json={"title": "Tarefa da Alice", "subtasks": [{"text": "Passo privado"}]},
    )
    sub_id = task.json()["subtasks"][0]["id"]

    res = await api_client.post(f"/api/focus/complete/{sub_id}", headers=bob["headers"])
    assert res.status_code == 404


async def test_focus_recommendation_prioritizes_overdue_and_quick_wins(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="focus_reco@example.com")
    headers = auth["headers"]
    now = datetime.now(UTC)

    # Sem tarefas -> has_recommendation = False
    empty = await api_client.get("/api/focus/recommendation", headers=headers)
    assert empty.status_code == 200
    assert empty.json()["has_recommendation"] is False

    # Tarefa futura normal
    await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Projeto futuro",
            "due_date": (now + timedelta(days=5)).isoformat(),
            "subtasks": [{"text": "Passo longo", "xp_reward": 20, "estimated_minutes": 30}],
        },
    )
    # Tarefa atrasada com um Quick Win
    await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Entrega atrasada",
            "due_date": (now - timedelta(hours=3)).isoformat(),
            "subtasks": [
                {"text": "Passo demorado atrasado", "xp_reward": 30, "estimated_minutes": 40},
                {"text": "Enviar rascunho rápido", "xp_reward": 20, "estimated_minutes": 4},
            ],
        },
    )

    reco = await api_client.get("/api/focus/recommendation", headers=headers)
    assert reco.status_code == 200
    data = reco.json()
    assert data["has_recommendation"] is True
    assert data["task_title"] == "Entrega atrasada"
    assert data["subtask_text"] == "Enviar rascunho rápido"
    assert data["is_quick_win"] is True
    assert (data["base_xp"], data["bonus_xp"], data["total_focus_xp"]) == (20, 3, 23)


async def test_user_analytics_returns_30_day_series_goals_and_badge_catalog(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="analytics@example.com")
    headers = auth["headers"]

    d0 = date(2026, 12, 14)
    sim_day = d0 - timedelta(days=2)
    monkeypatch.setattr(
        "app.services.gamification_service.current_activity_date",
        lambda: sim_day,
    )

    # Configura metas customizadas
    await api_client.patch(
        "/api/user/settings",
        headers=headers,
        json={"daily_xp_goal": 50, "daily_tasks_goal": 2},
    )

    task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Sprint de Estudos",
            "subtasks": [
                {"text": "Dia D-2", "xp_reward": 20},
                {"text": "Dia D-1", "xp_reward": 30},
                {"text": "Dia D0 Foco", "xp_reward": 40, "estimated_minutes": 5},
            ],
        },
    )
    subs = task.json()["subtasks"]

    # D-2: normal (+20 XP)
    await api_client.patch(f"/api/subtasks/{subs[0]['id']}", headers=headers, json={"completed": True})

    # D-1: normal (+30 XP)
    sim_day = d0 - timedelta(days=1)
    await api_client.patch(f"/api/subtasks/{subs[1]['id']}", headers=headers, json={"completed": True})

    # D0: foco (+40 + 6 = 46 XP, focus_sessions = 1, tarefa concluída, streak = 3)
    sim_day = d0
    await api_client.post(f"/api/focus/complete/{subs[2]['id']}", headers=headers)

    analytics_res = await api_client.get("/api/user/analytics", headers=headers)
    assert analytics_res.status_code == 200, analytics_res.text
    analytics = analytics_res.json()

    assert len(analytics["last_30_days"]) == 30
    assert len(analytics["last_7_days"]) == 7
    assert analytics["last_30_days"][-1]["activity_date"] == d0.isoformat()
    assert analytics["last_30_days"][-1]["xp_earned"] == 46
    assert analytics["last_30_days"][-1]["focus_sessions"] == 1
    assert analytics["last_30_days"][-2]["xp_earned"] == 30
    assert analytics["last_30_days"][-3]["xp_earned"] == 20
    assert analytics["last_30_days"][0]["xp_earned"] == 0

    assert analytics["daily_xp_goal"] == 50
    assert analytics["daily_tasks_goal"] == 2
    assert analytics["daily_xp_progress_percent"] == 92  # round(46 / 50 * 100)
    assert analytics["daily_tasks_progress_percent"] == 50  # 1 / 2
    assert analytics["total_focus_sessions"] == 1
    assert analytics["total_subtasks_completed"] == 3
    assert analytics["total_tasks_completed"] == 1

    badges_by_code = {b["code"]: b for b in analytics["badges"]}
    assert len(badges_by_code) == 8
    assert badges_by_code["first_step"]["unlocked"] is True
    assert badges_by_code["focus_initiate"]["unlocked"] is True
    assert badges_by_code["streak_3"]["unlocked"] is True
    assert badges_by_code["first_task_completed"]["unlocked"] is True
    assert badges_by_code["quick_win_starter"]["unlocked"] is True
    assert badges_by_code["streak_7"]["unlocked"] is False
    assert badges_by_code["streak_7"]["unlocked_at"] is None
