"""Rotas autenticadas de Inteligência Artificial: breakdown, rebuild seguro e teste de conexão."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.core.security import get_current_user
from app.models.task import Subtask, Task
from app.models.user import User, UserSettings
from app.schemas.ai import (
    AIBreakdownRequest,
    AIBreakdownResponse,
    AIClarificationNeededPayload,
    AIErrorResponse,
    AITestConnectionRequest,
    AITestConnectionResponse,
    AIWeeklyPlanRequest,
    AIWeeklyPlanResponse,
    TaskRebuildRequest,
    TaskRebuildResponse,
)
from app.schemas.task import TaskResponse
from app.services.ai_service import (
    generate_task_breakdown,
    generate_task_rebuild,
    generate_weekly_plan,
    test_ai_connection,
)
from app.services.gamification_service import (
    apply_xp_delta,
    compute_parent_task_status,
    get_or_create_daily_log,
    resolve_user_activity_date,
)
from app.services.task_service import allocate_next_task_display_code

router = APIRouter(prefix="/api", tags=["ai"])

_AI_503_RESPONSES = {
    status.HTTP_503_SERVICE_UNAVAILABLE: {
        "model": AIErrorResponse,
        "description": "Provedor externo de IA indisponível, sem chave ou resposta inválida.",
    }
}


def _normalize_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


async def _fetch_owned_task(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    task_id: uuid.UUID,
) -> Task:
    task = await db.scalar(
        select(Task)
        .options(selectinload(Task.subtasks))
        .where(Task.id == task_id, Task.user_id == user_id)
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tarefa não encontrada.",
        )
    return task


@router.post(
    "/ai/breakdown",
    response_model=AIBreakdownResponse,
    responses=_AI_503_RESPONSES,
    dependencies=[Depends(rate_limit("ai_ops", max_requests=25, window_seconds=60))],
)
async def breakdown_task_with_ai(
    payload: AIBreakdownRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AIBreakdownResponse:
    user_settings = await db.get(UserSettings, current_user.id)
    clarifications = payload.normalized_clarifications()

    llm_result, runtime = await generate_task_breakdown(
        task_text=payload.task_text,
        clarification_questions=payload.clarification_questions,
        clarification_answers=clarifications,
        user_settings=user_settings,
    )

    if isinstance(llm_result, AIClarificationNeededPayload):
        return AIBreakdownResponse(
            status="clarification_needed",
            questions=llm_result.questions,
            task=None,
            provider=runtime.provider,
            model=runtime.model,
        )

    display_code = await allocate_next_task_display_code(db, current_user.id)

    max_pos = await db.scalar(
        select(func.max(Task.position)).where(Task.user_id == current_user.id)
    )
    next_position = 0 if max_pos is None else int(max_pos) + 1

    description = llm_result.summary_description
    if not description:
        description = (
            f"Contexto informado: {'; '.join(clarifications)}"
            if clarifications
            else "Planejado com Inteligência Artificial"
        )

    new_task = Task(
        user_id=current_user.id,
        display_code=display_code,
        title=llm_result.suggested_title,
        description=description,
        difficulty=llm_result.difficulty,
        status="A Fazer",
        position=next_position,
        due_date=_normalize_utc(payload.due_date),
        tags=llm_result.suggested_tags,
    )
    db.add(new_task)
    await db.flush()

    for idx, sub_draft in enumerate(llm_result.subtasks):
        db.add(
            Subtask(
                task_id=new_task.id,
                text=sub_draft.text,
                xp_reward=sub_draft.xp_reward,
                estimated_minutes=sub_draft.estimated_minutes,
                completed=False,
                position=idx,
            )
        )

    await db.commit()
    saved_task = await _fetch_owned_task(db, user_id=current_user.id, task_id=new_task.id)
    return AIBreakdownResponse(
        status="success",
        questions=[],
        task=TaskResponse.model_validate(saved_task),
        provider=runtime.provider,
        model=runtime.model,
    )


@router.post(
    "/tasks/{task_id}/rebuild",
    response_model=TaskRebuildResponse,
    responses=_AI_503_RESPONSES,
    dependencies=[Depends(rate_limit("ai_ops", max_requests=25, window_seconds=60))],
)
async def rebuild_task_with_ai(
    task_id: uuid.UUID,
    payload: TaskRebuildRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskRebuildResponse:
    task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)
    user_settings = await db.get(UserSettings, current_user.id)

    sorted_existing = sorted(task.subtasks, key=lambda s: (s.position, s.created_at))
    completed_subs = [s for s in sorted_existing if s.completed]
    pending_subs = [s for s in sorted_existing if not s.completed]

    llm_result, runtime = await generate_task_rebuild(
        task_title=task.title,
        task_description=task.description,
        feedback=payload.feedback,
        completed_subtask_texts=(
            [s.text for s in completed_subs] if payload.preserve_completed else []
        ),
        user_settings=user_settings,
    )

    prev_status = task.status

    if payload.preserve_completed:
        for idx, comp in enumerate(completed_subs):
            comp.position = idx
        for pending in pending_subs:
            await db.delete(pending)

        start_pos = len(completed_subs)
        new_subtasks = [
            Subtask(
                task_id=task.id,
                text=draft.text,
                xp_reward=draft.xp_reward,
                estimated_minutes=draft.estimated_minutes,
                completed=False,
                position=start_pos + idx,
            )
            for idx, draft in enumerate(llm_result.subtasks)
        ]
        db.add_all(new_subtasks)
        preserved_count = len(completed_subs)
        effective_subtasks = [*completed_subs, *new_subtasks]
    else:
        if completed_subs:
            reverted_xp = sum(
                (s.awarded_xp if s.awarded_xp is not None else s.xp_reward)
                for s in completed_subs
            )
            current_user.total_xp = apply_xp_delta(current_user.total_xp, -reverted_xp)
            today = await resolve_user_activity_date(db, current_user.id)
            log = await get_or_create_daily_log(db, current_user.id, today)
            log.xp_earned -= reverted_xp
            log.subtasks_completed -= len(completed_subs)

        for existing in sorted_existing:
            await db.delete(existing)

        new_subtasks = [
            Subtask(
                task_id=task.id,
                text=draft.text,
                xp_reward=draft.xp_reward,
                estimated_minutes=draft.estimated_minutes,
                completed=False,
                position=idx,
            )
            for idx, draft in enumerate(llm_result.subtasks)
        ]
        db.add_all(new_subtasks)
        preserved_count = 0
        effective_subtasks = new_subtasks

    new_status = compute_parent_task_status(effective_subtasks)
    if prev_status == "Concluído" and new_status != "Concluído" and not payload.preserve_completed:
        today = await resolve_user_activity_date(db, current_user.id)
        log = await get_or_create_daily_log(db, current_user.id, today)
        log.tasks_completed -= 1

    task.difficulty = llm_result.difficulty
    if llm_result.summary_description:
        task.description = llm_result.summary_description
    if llm_result.suggested_tags and not task.tags:
        task.tags = llm_result.suggested_tags
    task.status = new_status
    task.updated_at = datetime.now(UTC)

    await db.commit()
    db.expire(task)
    refreshed = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)

    return TaskRebuildResponse(
        status="success",
        task=TaskResponse.model_validate(refreshed),
        preserved_subtasks_count=preserved_count,
        provider=runtime.provider,
        model=runtime.model,
    )


@router.post(
    "/ai/weekly-plan",
    response_model=AIWeeklyPlanResponse,
    responses=_AI_503_RESPONSES,
    dependencies=[Depends(rate_limit("ai_ops", max_requests=25, window_seconds=60))],
)
async def plan_week_with_ai(
    payload: AIWeeklyPlanRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AIWeeklyPlanResponse:
    """Disseca objetivos da semana em 2 a 7 cards editáveis (rascunho sem persistência imediata)."""
    user_settings = await db.get(UserSettings, current_user.id)
    clarifications = payload.normalized_clarifications()

    open_tasks = list(
        (
            await db.scalars(
                select(Task)
                .where(Task.user_id == current_user.id, Task.status != "Concluído")
                .order_by(Task.position.asc(), Task.created_at.asc())
            )
        ).all()
    )
    open_summaries = [
        {
            "title": t.title,
            "status": t.status,
            "difficulty": t.difficulty,
            "due_date": t.due_date.date().isoformat() if t.due_date is not None else None,
        }
        for t in open_tasks
    ]

    today = await resolve_user_activity_date(db, current_user.id)
    llm_result, runtime = await generate_weekly_plan(
        weekly_goal=payload.weekly_goal,
        reference_date_iso=today.isoformat(),
        existing_open_tasks=open_summaries,
        clarification_questions=payload.clarification_questions,
        clarification_answers=clarifications,
        user_settings=user_settings,
    )

    if isinstance(llm_result, AIClarificationNeededPayload):
        return AIWeeklyPlanResponse(
            status="clarification_needed",
            questions=llm_result.questions,
            week_summary="",
            cards=[],
            existing_open_tasks_count=len(open_tasks),
            provider=runtime.provider,
            model=runtime.model,
        )

    return AIWeeklyPlanResponse(
        status="success",
        questions=[],
        week_summary=llm_result.week_summary,
        cards=llm_result.cards,
        existing_open_tasks_count=len(open_tasks),
        provider=runtime.provider,
        model=runtime.model,
    )


@router.post(
    "/ai/test-connection",
    response_model=AITestConnectionResponse,
    responses=_AI_503_RESPONSES,
    dependencies=[Depends(rate_limit("ai_ops", max_requests=25, window_seconds=60))],
)
async def test_provider_connection(
    payload: AITestConnectionRequest = Body(default_factory=AITestConnectionRequest),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> AITestConnectionResponse:
    user_settings = await db.get(UserSettings, current_user.id)
    runtime, latency_ms = await test_ai_connection(
        user_settings=user_settings,
        override_provider=payload.ai_provider,
        override_model=payload.ai_model,
        override_api_key=payload.custom_api_key,
    )
    return AITestConnectionResponse(
        ok=True,
        provider=runtime.provider,
        model=runtime.model,
        latency_ms=latency_ms,
        detail=f"Conexão com '{runtime.provider}' ({runtime.model}) validada com sucesso.",
    )
