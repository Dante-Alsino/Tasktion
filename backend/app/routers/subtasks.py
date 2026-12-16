"""Rotas autenticadas de subtarefas: criação manual, edição/toggle atômico, exclusão e ordem."""

import uuid
from datetime import UTC, datetime
from http import HTTPStatus

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.task import Subtask, Task
from app.models.user import User
from app.schemas.task import (
    SubtaskCreate,
    SubtaskCreatedResponse,
    SubtaskDeleteResponse,
    SubtaskMutationResponse,
    SubtaskReorderRequest,
    SubtaskResponse,
    SubtaskUpdate,
    TaskResponse,
)
from app.services.gamification_service import (
    GamificationToggleOutcome,
    build_user_stats,
    compute_level_state,
    compute_parent_task_status,
    record_subtask_toggle,
    revert_deleted_subtask_and_recompute_parent,
)

router = APIRouter(prefix="/api", tags=["subtasks"])


async def _fetch_owned_task_with_subtasks(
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


async def _fetch_owned_task_by_subtask_id(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    subtask_id: uuid.UUID,
) -> tuple[Task, Subtask]:
    task = await db.scalar(
        select(Task)
        .join(Subtask, Subtask.task_id == Task.id)
        .options(selectinload(Task.subtasks))
        .where(Subtask.id == subtask_id, Task.user_id == user_id)
    )
    if task is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Subtarefa não encontrada.",
        )
    subtask = next(s for s in task.subtasks if s.id == subtask_id)
    return task, subtask


@router.post(
    "/tasks/{task_id}/subtasks",
    response_model=SubtaskCreatedResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_manual_subtask(
    task_id: uuid.UUID,
    payload: SubtaskCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubtaskCreatedResponse:
    task = await _fetch_owned_task_with_subtasks(
        db, user_id=current_user.id, task_id=task_id
    )
    next_pos = max((s.position for s in task.subtasks), default=-1) + 1

    new_subtask = Subtask(
        task_id=task.id,
        text=payload.text,
        xp_reward=payload.xp_reward,
        estimated_minutes=payload.estimated_minutes,
        completed=False,
        position=next_pos,
    )
    task.subtasks.append(new_subtask)
    task.status = compute_parent_task_status(task.subtasks)
    task.updated_at = datetime.now(UTC)

    await db.commit()
    await db.refresh(new_subtask)

    base_data = SubtaskResponse.model_validate(new_subtask).model_dump()
    return SubtaskCreatedResponse(**base_data, parent_task_status=task.status)


@router.post("/tasks/{task_id}/subtasks/reorder", response_model=TaskResponse)
async def reorder_subtasks(
    task_id: uuid.UUID,
    payload: SubtaskReorderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    task = await _fetch_owned_task_with_subtasks(
        db, user_id=current_user.id, task_id=task_id
    )
    subtasks_by_id = {s.id: s for s in task.subtasks}

    for sid in payload.subtask_ids:
        if sid not in subtasks_by_id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subtarefa não encontrada nesta tarefa.",
            )

    if len(payload.subtask_ids) != len(subtasks_by_id):
        raise HTTPException(
            status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
            detail="A lista de reordenação deve incluir todas as subtarefas da tarefa.",
        )

    for idx, sid in enumerate(payload.subtask_ids):
        subtasks_by_id[sid].position = idx

    task.updated_at = datetime.now(UTC)
    await db.commit()

    refreshed = await _fetch_owned_task_with_subtasks(
        db, user_id=current_user.id, task_id=task_id
    )
    return TaskResponse.model_validate(refreshed)


@router.patch("/subtasks/{subtask_id}", response_model=SubtaskMutationResponse)
async def update_or_toggle_subtask(
    subtask_id: uuid.UUID,
    payload: SubtaskUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubtaskMutationResponse:
    task, subtask = await _fetch_owned_task_by_subtask_id(
        db, user_id=current_user.id, subtask_id=subtask_id
    )
    updates = payload.model_dump(exclude_unset=True)

    if "text" in updates:
        if updates["text"] is None:
            raise HTTPException(
                status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
                detail="O campo 'text' não pode ser nulo.",
            )
        subtask.text = updates["text"]

    if "estimated_minutes" in updates:
        subtask.estimated_minutes = updates["estimated_minutes"]

    if "completed" in updates:
        if updates["completed"] is None:
            raise HTTPException(
                status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
                detail="O campo 'completed' não pode ser nulo.",
            )
        outcome = await record_subtask_toggle(
            db,
            user=current_user,
            task=task,
            subtask=subtask,
            new_completed=updates["completed"],
        )
    else:
        current_level = compute_level_state(current_user.total_xp).level
        outcome = GamificationToggleOutcome(
            previous_level=current_level,
            new_level=current_level,
            leveled_up=False,
            newly_unlocked_badges=[],
        )

    if updates:
        task.updated_at = datetime.now(UTC)
        await db.commit()
        await db.refresh(subtask)

    user_stats = await build_user_stats(db, current_user)
    return SubtaskMutationResponse(
        subtask=SubtaskResponse.model_validate(subtask),
        parent_task_status=task.status,
        user_stats=user_stats,
        leveled_up=outcome.leveled_up,
        previous_level=outcome.previous_level,
        new_level=outcome.new_level,
        newly_unlocked_badges=outcome.newly_unlocked_badges,
    )


@router.delete("/subtasks/{subtask_id}", response_model=SubtaskDeleteResponse)
async def delete_subtask(
    subtask_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubtaskDeleteResponse:
    task, subtask = await _fetch_owned_task_by_subtask_id(
        db, user_id=current_user.id, subtask_id=subtask_id
    )
    remaining = sorted(
        [s for s in task.subtasks if s.id != subtask_id],
        key=lambda s: (s.position, s.created_at),
    )
    for idx, item in enumerate(remaining):
        item.position = idx

    await revert_deleted_subtask_and_recompute_parent(
        db,
        user=current_user,
        task=task,
        subtask=subtask,
        remaining_subtasks=remaining,
    )
    task.updated_at = datetime.now(UTC)
    await db.delete(subtask)
    await db.commit()

    user_stats = await build_user_stats(db, current_user)
    return SubtaskDeleteResponse(
        deleted_subtask_id=subtask_id,
        parent_task_status=task.status,
        user_stats=user_stats,
    )
