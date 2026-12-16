"""Rotas autenticadas do Modo Foco IA (`/api/focus/*`): recomendação e bônus +15% XP."""

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.task import Subtask, Task
from app.models.user import User
from app.schemas.gamification import (
    FocusRecommendationResponse,
    UnlockedBadgeResponse,
    UserStatsResponse,
)
from app.schemas.task import QUICK_WIN_MAX_MINUTES, SubtaskResponse, TaskStatus
from app.services.gamification_service import (
    build_user_stats,
    compute_focus_bonus_xp,
    record_subtask_toggle,
)

router = APIRouter(prefix="/api/focus", tags=["focus"])


class FocusCompleteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    subtask: SubtaskResponse
    parent_task_status: TaskStatus
    base_xp: int
    bonus_xp: int
    total_xp_awarded: int
    user_stats: UserStatsResponse
    leveled_up: bool
    previous_level: int
    new_level: int
    newly_unlocked_badges: list[UnlockedBadgeResponse]


def _pick_best_pending_step(tasks: list[Task], now_utc: datetime) -> tuple[Task, Subtask, str] | None:
    """Seleciona o próximo passo mais estratégico: atrasadas > prazo próximo > Em Andamento > Vitória Rápida."""
    candidates: list[tuple[tuple, Task, Subtask, str]] = []

    for task in tasks:
        if task.status == "Concluído":
            continue
        pending_subs = sorted(
            [s for s in task.subtasks if not s.completed],
            key=lambda s: (s.position, s.created_at),
        )
        if not pending_subs:
            continue

        is_overdue = bool(task.due_date is not None and task.due_date < now_utc)
        has_due = task.due_date is not None
        due_ts = task.due_date.timestamp() if task.due_date is not None else float("inf")
        is_in_progress = task.status == "Em Andamento"

        for sub in pending_subs:
            is_quick_win = (
                sub.estimated_minutes is not None
                and sub.estimated_minutes <= QUICK_WIN_MAX_MINUTES
            )
            if is_overdue:
                reason = "Tarefa com prazo atrasado — prioridade máxima."
            elif is_in_progress and is_quick_win:
                reason = "Vitória Rápida em tarefa já em andamento para manter o ritmo."
            elif is_in_progress:
                reason = "Próximo passo da tarefa que você já iniciou."
            elif is_quick_win:
                reason = "Vitória Rápida (≤ 5 min) ideal para destravar a execução."
            elif has_due:
                reason = "Tarefa com prazo próximo no seu quadro."
            else:
                reason = "Próximo passo pendente na sua fila de tarefas."

            rank_key = (
                0 if is_overdue else 1,
                0 if has_due else 1,
                due_ts,
                0 if is_in_progress else 1,
                0 if is_quick_win else 1,
                task.position,
                sub.position,
            )
            candidates.append((rank_key, task, sub, reason))

    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0])
    _, best_task, best_sub, best_reason = candidates[0]
    return best_task, best_sub, best_reason


@router.get("/recommendation", response_model=FocusRecommendationResponse)
async def get_focus_recommendation(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FocusRecommendationResponse:
    tasks = list(
        (
            await db.scalars(
                select(Task)
                .options(selectinload(Task.subtasks))
                .where(Task.user_id == current_user.id, Task.status != "Concluído")
                .order_by(Task.position.asc(), Task.created_at.asc())
            )
        ).all()
    )

    picked = _pick_best_pending_step(tasks, datetime.now(UTC))
    if picked is None:
        return FocusRecommendationResponse(has_recommendation=False)

    task, sub, reason = picked
    bonus_xp, total_xp = compute_focus_bonus_xp(sub.xp_reward)
    is_quick_win = (
        sub.estimated_minutes is not None and sub.estimated_minutes <= QUICK_WIN_MAX_MINUTES
    )

    return FocusRecommendationResponse(
        has_recommendation=True,
        task_id=task.id,
        task_display_code=task.display_code,
        task_title=task.title,
        task_difficulty=task.difficulty,
        subtask_id=sub.id,
        subtask_text=sub.text,
        estimated_minutes=sub.estimated_minutes,
        is_quick_win=is_quick_win,
        base_xp=sub.xp_reward,
        bonus_xp=bonus_xp,
        total_focus_xp=total_xp,
        reason=reason,
    )


@router.post("/complete/{subtask_id}", response_model=FocusCompleteResponse)
async def complete_subtask_in_focus_mode(
    subtask_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FocusCompleteResponse:
    task = await db.scalar(
        select(Task)
        .join(Subtask, Subtask.task_id == Task.id)
        .options(selectinload(Task.subtasks))
        .where(Subtask.id == subtask_id, Task.user_id == current_user.id)
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subtarefa não encontrada.",
        )

    subtask = next(s for s in task.subtasks if s.id == subtask_id)
    if subtask.completed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Esta subtarefa já foi concluída anteriormente.",
        )

    bonus_xp, total_awarded = compute_focus_bonus_xp(subtask.xp_reward)

    outcome = await record_subtask_toggle(
        db,
        user=current_user,
        task=task,
        subtask=subtask,
        new_completed=True,
        xp_override=total_awarded,
        is_focus_session=True,
    )
    task.updated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(subtask)

    user_stats = await build_user_stats(db, current_user)
    return FocusCompleteResponse(
        subtask=SubtaskResponse.model_validate(subtask),
        parent_task_status=task.status,
        base_xp=subtask.xp_reward,
        bonus_xp=bonus_xp,
        total_xp_awarded=total_awarded,
        user_stats=user_stats,
        leveled_up=outcome.leveled_up,
        previous_level=outcome.previous_level,
        new_level=outcome.new_level,
        newly_unlocked_badges=outcome.newly_unlocked_badges,
    )
