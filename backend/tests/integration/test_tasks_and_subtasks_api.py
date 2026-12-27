"""Portão da Fase 3: gamificação anti-exploit, streak/logs diários, CRUD, ordem e isolamento."""

import uuid
from datetime import UTC, date, datetime, timedelta

import pytest
from httpx import AsyncClient

pytestmark = pytest.mark.integration


# ----------------------------------------------------------------------------
# 1. Prova Anti-Exploit de XP (50 ciclos no limiar de Level Up)
# ----------------------------------------------------------------------------
async def test_anti_xp_exploit_50_toggles_across_level_boundary(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="antiexploit@example.com")
    headers = auth["headers"]

    # Ganha exatamente 140 XP iniciais (fica a 10 XP do Nível 2 = 150 XP)
    setup_task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Base de XP",
            "subtasks": [
                {"text": "Passo base", "xp_reward": 140},
                {"text": "Passo limiar", "xp_reward": 20, "estimated_minutes": 5},
            ],
        },
    )
    assert setup_task.status_code == 201
    sub_base_id = setup_task.json()["subtasks"][0]["id"]
    sub_boundary_id = setup_task.json()["subtasks"][1]["id"]

    res_base = await api_client.patch(
        f"/api/subtasks/{sub_base_id}",
        headers=headers,
        json={"completed": True},
    )
    assert res_base.status_code == 200
    assert res_base.json()["user_stats"]["total_xp"] == 140
    assert res_base.json()["user_stats"]["level"] == 1

    # Marca e desmarca 50 vezes seguidas a subtarefa de +20 XP no limiar 140 -> 160 -> 140
    for iteration in range(50):
        up = await api_client.patch(
            f"/api/subtasks/{sub_boundary_id}",
            headers=headers,
            json={"completed": True},
        )
        assert up.status_code == 200
        up_data = up.json()
        assert up_data["leveled_up"] is True
        assert up_data["user_stats"]["total_xp"] == 160
        assert up_data["user_stats"]["level"] == 2
        assert up_data["user_stats"]["xp"] == 10
        assert up_data["parent_task_status"] == "Concluído"
        if iteration == 0:
            unlocked_codes = {b["code"] for b in up_data["newly_unlocked_badges"]}
            assert {"first_task_completed", "quick_win_starter"} <= unlocked_codes
        else:
            # Idempotência de badges: nenhum badge repetido nos ciclos seguintes
            assert up_data["newly_unlocked_badges"] == []

        down = await api_client.patch(
            f"/api/subtasks/{sub_boundary_id}",
            headers=headers,
            json={"completed": False},
        )
        assert down.status_code == 200
        down_data = down.json()
        assert down_data["leveled_up"] is False
        assert down_data["user_stats"]["total_xp"] == 140
        assert down_data["user_stats"]["level"] == 1
        assert down_data["user_stats"]["xp"] == 140
        assert down_data["user_stats"]["required_xp"] == 150
        assert down_data["parent_task_status"] == "Em Andamento"

    final_stats = await api_client.get("/api/user/stats", headers=headers)
    assert final_stats.status_code == 200
    assert final_stats.json()["total_xp"] == 140
    assert final_stats.json()["level"] == 1


# ----------------------------------------------------------------------------
# 2. Prova de Streak, Virada de Dia e Preservação de Recorde
# ----------------------------------------------------------------------------
async def test_streak_and_daily_activity_rollover_across_days(
    api_client: AsyncClient,
    register_user_helper,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = await register_user_helper(email="streak@example.com")
    headers = auth["headers"]

    d0 = date(2026, 12, 14)
    current_sim_day = d0 - timedelta(days=2)  # D-2

    monkeypatch.setattr(
        "app.services.gamification_service.current_activity_date",
        lambda: current_sim_day,
    )

    task_res = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Rotina de Estudos",
            "subtasks": [
                {"text": "Dia D-2", "xp_reward": 30},
                {"text": "Dia D-1", "xp_reward": 40},
                {"text": "Dia D0", "xp_reward": 50},
                {"text": "Pós-hiato", "xp_reward": 25},
            ],
        },
    )
    assert task_res.status_code == 201
    sub_ids = [s["id"] for s in task_res.json()["subtasks"]]

    # D-2 -> streak = 1, today_xp = 30
    r_d_minus_2 = await api_client.patch(
        f"/api/subtasks/{sub_ids[0]}", headers=headers, json={"completed": True}
    )
    assert r_d_minus_2.status_code == 200
    assert r_d_minus_2.json()["user_stats"]["streak"] == 1
    assert r_d_minus_2.json()["user_stats"]["today_xp"] == 30

    # D-1 -> antes de concluir algo, today_xp zera na virada do dia; depois vai a 40 e streak = 2
    current_sim_day = d0 - timedelta(days=1)
    morning_stats = await api_client.get("/api/user/stats", headers=headers)
    assert morning_stats.json()["today_xp"] == 0

    r_d_minus_1 = await api_client.patch(
        f"/api/subtasks/{sub_ids[1]}", headers=headers, json={"completed": True}
    )
    assert r_d_minus_1.json()["user_stats"]["streak"] == 2
    assert r_d_minus_1.json()["user_stats"]["record_streak"] == 2
    assert r_d_minus_1.json()["user_stats"]["today_xp"] == 40

    # D0 -> streak = 3, record_streak = 3, today_xp = 50 e badge streak_3 desbloqueado
    current_sim_day = d0
    r_d0 = await api_client.patch(
        f"/api/subtasks/{sub_ids[2]}", headers=headers, json={"completed": True}
    )
    d0_body = r_d0.json()
    assert d0_body["user_stats"]["streak"] == 3
    assert d0_body["user_stats"]["record_streak"] == 3
    assert d0_body["user_stats"]["today_xp"] == 50
    assert "streak_3" in {b["code"] for b in d0_body["newly_unlocked_badges"]}

    # Hiato de 2 dias sem atividade (D+1 e D+2 vazios -> atividade em D+3)
    current_sim_day = d0 + timedelta(days=3)
    r_after_gap = await api_client.patch(
        f"/api/subtasks/{sub_ids[3]}", headers=headers, json={"completed": True}
    )
    gap_stats = r_after_gap.json()["user_stats"]
    assert gap_stats["streak"] == 1
    assert gap_stats["record_streak"] == 3
    assert gap_stats["today_xp"] == 25
    assert gap_stats["today_tasks"] == 1


# ----------------------------------------------------------------------------
# 3. Transições Automáticas da Tarefa Pai (Toggle, Edição Inline, Adição e Exclusão)
# ----------------------------------------------------------------------------
async def test_parent_task_transitions_and_subtask_crud(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="transitions@example.com")
    headers = auth["headers"]

    created = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Migrar Banco de Produção",
            "difficulty": "Demorado",
            "subtasks": [
                {"text": "Fazer backup", "xp_reward": 30},
                {"text": "Rodar Alembic", "xp_reward": 40},
                {"text": "Validar saúde", "xp_reward": 30},
            ],
        },
    )
    assert created.status_code == 201
    task_id = created.json()["id"]
    subs = created.json()["subtasks"]
    assert created.json()["status"] == "A Fazer"

    # Edição inline de texto e tempo estimado (Quick Win <= 5 min)
    edited_sub = await api_client.patch(
        f"/api/subtasks/{subs[0]['id']}",
        headers=headers,
        json={"text": "Fazer backup completo", "estimated_minutes": 4},
    )
    assert edited_sub.status_code == 200
    assert edited_sub.json()["subtask"]["text"] == "Fazer backup completo"
    assert edited_sub.json()["subtask"]["is_quick_win"] is True
    assert edited_sub.json()["parent_task_status"] == "A Fazer"

    # Marcar 1 de 3 -> Em Andamento
    step1 = await api_client.patch(
        f"/api/subtasks/{subs[0]['id']}", headers=headers, json={"completed": True}
    )
    assert step1.json()["parent_task_status"] == "Em Andamento"

    # Marcar 2 e 3 de 3 -> Concluído + badge hard_task_master
    await api_client.patch(
        f"/api/subtasks/{subs[1]['id']}", headers=headers, json={"completed": True}
    )
    step3 = await api_client.patch(
        f"/api/subtasks/{subs[2]['id']}", headers=headers, json={"completed": True}
    )
    assert step3.json()["parent_task_status"] == "Concluído"
    assert "hard_task_master" in {b["code"] for b in step3.json()["newly_unlocked_badges"]}

    # Adicionar 4ª subtarefa manual -> reabre imediatamente para Em Andamento
    added = await api_client.post(
        f"/api/tasks/{task_id}/subtasks",
        headers=headers,
        json={"text": "Monitorar logs pós-deploy", "estimated_minutes": 10},
    )
    assert added.status_code == 201
    assert added.json()["parent_task_status"] == "Em Andamento"
    manual_sub_id = added.json()["id"]

    # Excluir a 4ª subtarefa pendente -> as 3 restantes estão concluídas, volta para Concluído
    deleted_pending = await api_client.delete(
        f"/api/subtasks/{manual_sub_id}", headers=headers
    )
    assert deleted_pending.status_code == 200
    assert deleted_pending.json()["parent_task_status"] == "Concluído"
    assert deleted_pending.json()["user_stats"]["total_xp"] == 100

    # Excluir subtarefa concluída estorna o XP correspondente; excluir todas volta para A Fazer
    for sub in subs:
        del_res = await api_client.delete(f"/api/subtasks/{sub['id']}", headers=headers)
        assert del_res.status_code == 200

    task_after = await api_client.get(f"/api/tasks/{task_id}", headers=headers)
    assert task_after.json()["status"] == "A Fazer"
    assert task_after.json()["subtasks"] == []
    stats_after = await api_client.get("/api/user/stats", headers=headers)
    assert stats_after.json()["total_xp"] == 0


# ----------------------------------------------------------------------------
# 4. Estabilidade de Ordem, Display Codes Sequenciais e Reordenação Persistida
# ----------------------------------------------------------------------------
async def test_display_codes_order_stability_and_reordering(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="ordering@example.com")
    headers = auth["headers"]

    created_tasks = []
    for i in range(1, 6):
        res = await api_client.post(
            "/api/tasks",
            headers=headers,
            json={
                "title": f"Tarefa {i}",
                "subtasks": [
                    {"text": f"Passo A da {i}"},
                    {"text": f"Passo B da {i}"},
                    {"text": f"Passo C da {i}"},
                ],
            },
        )
        assert res.status_code == 201
        created_tasks.append(res.json())

    assert [t["display_code"] for t in created_tasks] == [
        "TSK-001",
        "TSK-002",
        "TSK-003",
        "TSK-004",
        "TSK-005",
    ]

    # Atualizar a tarefa 3 (PATCH + toggle de subtarefa) NÃO altera sua posição na listagem
    task_3 = created_tasks[2]
    patch_res = await api_client.patch(
        f"/api/tasks/{task_3['id']}",
        headers=headers,
        json={"title": "Tarefa 3 Editada", "difficulty": "Demorado", "tags": ["#critico"]},
    )
    assert patch_res.status_code == 200
    await api_client.patch(
        f"/api/subtasks/{task_3['subtasks'][0]['id']}",
        headers=headers,
        json={"completed": True},
    )

    listed = await api_client.get("/api/tasks", headers=headers)
    assert listed.status_code == 200
    assert [t["display_code"] for t in listed.json()] == [
        "TSK-001",
        "TSK-002",
        "TSK-003",
        "TSK-004",
        "TSK-005",
    ]

    # Reordenar subtarefas da tarefa 3 (C, A, B)
    sub_ids_t3 = [s["id"] for s in task_3["subtasks"]]
    new_sub_order = [sub_ids_t3[2], sub_ids_t3[0], sub_ids_t3[1]]
    reordered_subs = await api_client.post(
        f"/api/tasks/{task_3['id']}/subtasks/reorder",
        headers=headers,
        json={"subtask_ids": new_sub_order},
    )
    assert reordered_subs.status_code == 200
    assert [s["id"] for s in reordered_subs.json()["subtasks"]] == new_sub_order

    # Reordenar cards do Kanban colocando TSK-005 no topo em Em Andamento
    reorder_payload = {
        "items": [
            {"id": created_tasks[4]["id"], "position": 0, "status": "Em Andamento"},
            {"id": created_tasks[0]["id"], "position": 1},
            {"id": created_tasks[1]["id"], "position": 2},
            {"id": created_tasks[2]["id"], "position": 3},
            {"id": created_tasks[3]["id"], "position": 4},
        ]
    }
    reordered_tasks = await api_client.post(
        "/api/tasks/reorder", headers=headers, json=reorder_payload
    )
    assert reordered_tasks.status_code == 200
    assert [t["display_code"] for t in reordered_tasks.json()] == [
        "TSK-005",
        "TSK-001",
        "TSK-002",
        "TSK-003",
        "TSK-004",
    ]
    assert reordered_tasks.json()[0]["status"] == "Em Andamento"


# ----------------------------------------------------------------------------
# 5. Filtros Combinados em GET /api/tasks (search, difficulty, tag, overdue)
# ----------------------------------------------------------------------------
async def test_tasks_combined_filters(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="filters@example.com")
    headers = auth["headers"]
    now = datetime.now(UTC)

    # TSK-001: Atrasada, Demorado, #backend
    await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Refatorar API FastAPI",
            "description": "Otimizar queries SQLAlchemy",
            "difficulty": "Demorado",
            "due_date": (now - timedelta(days=1)).isoformat(),
            "tags": ["#Backend", "Python"],
        },
    )
    # TSK-002: Prazo no futuro, Fácil, #estudos
    await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Ler documentação React",
            "difficulty": "Fácil",
            "due_date": (now + timedelta(days=3)).isoformat(),
            "tags": ["estudos"],
        },
    )
    # TSK-003: Prazo no passado, mas já Concluído (NÃO deve aparecer em overdue=true)
    await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Configurar Docker",
            "difficulty": "Médio",
            "status": "Concluído",
            "due_date": (now - timedelta(days=2)).isoformat(),
            "tags": ["devops", "backend"],
        },
    )

    overdue_only = await api_client.get("/api/tasks", headers=headers, params={"overdue": True})
    assert [t["display_code"] for t in overdue_only.json()] == ["TSK-001"]

    by_tag = await api_client.get("/api/tasks", headers=headers, params={"tag": "#backend"})
    assert [t["display_code"] for t in by_tag.json()] == ["TSK-001", "TSK-003"]

    combined = await api_client.get(
        "/api/tasks",
        headers=headers,
        params={"search": "sqlalchemy", "difficulty": "Demorado", "tag": "python", "overdue": True},
    )
    assert [t["display_code"] for t in combined.json()] == ["TSK-001"]


# ----------------------------------------------------------------------------
# 6. Isolamento Multi-Tenant Estrito (404 Not Found) e Validação 422
# ----------------------------------------------------------------------------
async def test_multi_tenant_isolation_returns_404_on_every_endpoint(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    user_a = await register_user_helper(name="User A", email="usera@example.com")
    user_b = await register_user_helper(name="User B", email="userb@example.com")

    task_a_res = await api_client.post(
        "/api/tasks",
        headers=user_a["headers"],
        json={
            "title": "Segredo do Usuário A",
            "subtasks": [{"text": "Subtarefa A1"}, {"text": "Subtarefa A2"}],
        },
    )
    task_a = task_a_res.json()
    task_a_id = task_a["id"]
    sub_a1_id = task_a["subtasks"][0]["id"]
    sub_a2_id = task_a["subtasks"][1]["id"]

    # User B vê lista vazia e seu próprio contador começa em TSK-001
    list_b = await api_client.get("/api/tasks", headers=user_b["headers"])
    assert list_b.json() == []
    task_b_res = await api_client.post(
        "/api/tasks", headers=user_b["headers"], json={"title": "Tarefa própria de B"}
    )
    assert task_b_res.json()["display_code"] == "TSK-001"

    # Todas as operações de User B contra recursos de User A retornam 404 Not Found
    checks = [
        await api_client.get(f"/api/tasks/{task_a_id}", headers=user_b["headers"]),
        await api_client.patch(
            f"/api/tasks/{task_a_id}", headers=user_b["headers"], json={"title": "Hack"}
        ),
        await api_client.delete(f"/api/tasks/{task_a_id}", headers=user_b["headers"]),
        await api_client.post(
            "/api/tasks/reorder",
            headers=user_b["headers"],
            json={"items": [{"id": task_a_id, "position": 0}]},
        ),
        await api_client.post(
            f"/api/tasks/{task_a_id}/subtasks",
            headers=user_b["headers"],
            json={"text": "Injetado"},
        ),
        await api_client.post(
            f"/api/tasks/{task_a_id}/subtasks/reorder",
            headers=user_b["headers"],
            json={"subtask_ids": [sub_a2_id, sub_a1_id]},
        ),
        await api_client.patch(
            f"/api/subtasks/{sub_a1_id}",
            headers=user_b["headers"],
            json={"completed": True},
        ),
        await api_client.delete(f"/api/subtasks/{sub_a1_id}", headers=user_b["headers"]),
    ]
    for resp in checks:
        assert resp.status_code == 404, resp.text


async def test_schemas_reject_invalid_payloads_with_422(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    auth = await register_user_helper(email="invalid422@example.com")
    headers = auth["headers"]

    for bad_task in (
        {"title": ""},
        {"title": "   "},
        {"title": "Ok", "difficulty": "Impossível"},
        {"title": "Ok", "status": "Arquivado"},
    ):
        res = await api_client.post("/api/tasks", headers=headers, json=bad_task)
        assert res.status_code == 422

    valid_task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Tarefa válida", "subtasks": [{"text": "S1"}, {"text": "S2"}]},
    )
    task_id = valid_task.json()["id"]
    s1_id = valid_task.json()["subtasks"][0]["id"]

    # PATCH nulo em campo obrigatório
    null_title = await api_client.patch(
        f"/api/tasks/{task_id}", headers=headers, json={"title": None}
    )
    assert null_title.status_code == 422

    # Subtarefa vazia ou tempo estimado <= 0
    for bad_sub in ({"text": "   "}, {"text": "Ok", "estimated_minutes": 0}, {"text": "Ok", "xp_reward": -5}):
        res = await api_client.post(f"/api/tasks/{task_id}/subtasks", headers=headers, json=bad_sub)
        assert res.status_code == 422

    # Reordenação de subtarefas incompleta ou duplicada -> 422; com ID inexistente -> 404
    incomplete_reorder = await api_client.post(
        f"/api/tasks/{task_id}/subtasks/reorder",
        headers=headers,
        json={"subtask_ids": [s1_id]},
    )
    assert incomplete_reorder.status_code == 422

    dup_reorder = await api_client.post(
        f"/api/tasks/{task_id}/subtasks/reorder",
        headers=headers,
        json={"subtask_ids": [s1_id, s1_id]},
    )
    assert dup_reorder.status_code == 422

    unknown_sub_reorder = await api_client.post(
        f"/api/tasks/{task_id}/subtasks/reorder",
        headers=headers,
        json={"subtask_ids": [s1_id, str(uuid.uuid4())]},
    )
    assert unknown_sub_reorder.status_code == 404


async def test_concurrent_task_creation_allocates_unique_sequential_display_codes(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    """Regressão Ponto #3 (A-03): criações simultâneas nunca colidem em `display_code`."""
    import asyncio

    auth = await register_user_helper(email="concurrent_seq@example.com")
    headers = auth["headers"]

    responses = await asyncio.gather(
        *[
            api_client.post(
                "/api/tasks",
                headers=headers,
                json={"title": f"Tarefa Concorrente {i}"},
            )
            for i in range(1, 6)
        ]
    )
    assert all(res.status_code == 201 for res in responses), [r.text for r in responses]
    codes = {res.json()["display_code"] for res in responses}
    assert codes == {"TSK-001", "TSK-002", "TSK-003", "TSK-004", "TSK-005"}


async def test_api_blocks_marking_task_completed_with_pending_subtasks(
    api_client: AsyncClient,
    register_user_helper,
) -> None:
    """Garante 409 Conflict em PATCH e reorder ao forçar Concluído com passos abertos."""
    auth = await register_user_helper(email="complete_guard@example.com")
    headers = auth["headers"]

    created = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={
            "title": "Tarefa com passos",
            "subtasks": [{"text": "Passo 1"}, {"text": "Passo 2"}],
        },
    )
    assert created.status_code == 201
    task_id = created.json()["id"]

    patch_res = await api_client.patch(
        f"/api/tasks/{task_id}",
        headers=headers,
        json={"status": "Concluído"},
    )
    assert patch_res.status_code == 409

    reorder_res = await api_client.post(
        "/api/tasks/reorder",
        headers=headers,
        json={"items": [{"id": task_id, "position": 0, "status": "Concluído"}]},
    )
    assert reorder_res.status_code == 409

    # Tarefa sem subtarefas pode ser marcada como Concluído normalmente
    no_sub_task = await api_client.post(
        "/api/tasks",
        headers=headers,
        json={"title": "Tarefa simples sem passos"},
    )
    simple_id = no_sub_task.json()["id"]
    ok_patch = await api_client.patch(
        f"/api/tasks/{simple_id}",
        headers=headers,
        json={"status": "Concluído"},
    )
    assert ok_patch.status_code == 200
    assert ok_patch.json()["status"] == "Concluído"
