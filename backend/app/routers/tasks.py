"""Rotas autenticadas de CRUD, filtragem e reordenação de tarefas (`/api/tasks/*`)."""

import uuid
from datetime import UTC, datetime
from http import HTTPStatus

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.task import Subtask, Task
from app.models.user import User
from app.schemas.task import (
    TaskBatchCreateRequest,
    TaskCreate,
    TaskDeleteResponse,
    TaskDifficulty,
    TaskReorderRequest,
    TaskResponse,
    TaskStatus,
    TaskUpdate,
)
from app.services.task_service import allocate_next_task_display_code

router = APIRouter(prefix="/api/tasks", tags=["tasks"])

_NON_NULLABLE_UPDATE_FIELDS = {"title", "difficulty", "status", "tags"}


def _normalize_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _escape_like(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _ensure_can_mark_completed(task: Task, next_status: TaskStatus | None) -> None:
    """Impede marcar uma tarefa como 'Concluído' via API enquanto houver subtarefas pendentes."""
    if next_status != "Concluído" or task.status == "Concluído":
        return
    pending_count = sum(1 for sub in (task.subtasks or []) if not sub.completed)
    if pending_count > 0:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Conclua os {pending_count} passo(s) pendente(s) antes de marcar "
                "esta tarefa como Concluído."
            ),
        )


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


@router.get("", response_model=list[TaskResponse])
async def list_tasks(
    status_filter: TaskStatus | None = Query(default=None, alias="status"),
    difficulty: TaskDifficulty | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    tag: str | None = Query(default=None, max_length=40),
    overdue: bool | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[TaskResponse]:
    stmt = (
        select(Task)
        .options(selectinload(Task.subtasks))
        .where(Task.user_id == current_user.id)
    )

    if status_filter is not None:
        stmt = stmt.where(Task.status == status_filter)
    if difficulty is not None:
        stmt = stmt.where(Task.difficulty == difficulty)
    if search is not None and search.strip():
        pattern = f"%{_escape_like(search.strip())}%"
        stmt = stmt.where(
            or_(
                Task.title.ilike(pattern, escape="\\"),
                Task.description.ilike(pattern, escape="\\"),
            )
        )

    now_utc = datetime.now(UTC)
    if overdue is True:
        stmt = stmt.where(
            Task.due_date.is_not(None),
            Task.due_date < now_utc,
            Task.status != "Concluído",
        )
    elif overdue is False:
        stmt = stmt.where(
            or_(
                Task.due_date.is_(None),
                Task.due_date >= now_utc,
                Task.status == "Concluído",
            )
        )

    stmt = stmt.order_by(Task.position.asc(), Task.created_at.asc())
    tasks = list((await db.scalars(stmt)).all())

    if tag is not None and tag.strip():
        needle = tag.strip().lstrip("#").strip().lower()
        tasks = [
            t
            for t in tasks
            if any(str(existing_tag).lower() == needle for existing_tag in (t.tags or []))
        ]

    return [TaskResponse.model_validate(t) for t in tasks]


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    payload: TaskCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    display_code = await allocate_next_task_display_code(db, current_user.id)

    max_pos = await db.scalar(
        select(func.max(Task.position)).where(Task.user_id == current_user.id)
    )
    next_position = 0 if max_pos is None else int(max_pos) + 1

    task = Task(
        user_id=current_user.id,
        display_code=display_code,
        title=payload.title,
        description=payload.description,
        difficulty=payload.difficulty,
        status=payload.status,
        position=next_position,
        due_date=_normalize_utc(payload.due_date),
        tags=payload.tags,
    )
    db.add(task)
    await db.flush()

    for idx, sub_payload in enumerate(payload.subtasks):
        db.add(
            Subtask(
                task_id=task.id,
                text=sub_payload.text,
                xp_reward=sub_payload.xp_reward,
                estimated_minutes=sub_payload.estimated_minutes,
                completed=False,
                position=idx,
            )
        )

    await db.commit()
    saved_task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task.id)
    return TaskResponse.model_validate(saved_task)


@router.post("/batch", response_model=list[TaskResponse], status_code=status.HTTP_201_CREATED)
async def create_tasks_batch(
    payload: TaskBatchCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[TaskResponse]:
    """Cria múltiplos cards (ex.: confirmação do Cronograma Semanal) em um único commit atômico."""
    max_pos = await db.scalar(
        select(func.max(Task.position)).where(Task.user_id == current_user.id)
    )
    next_position = 0 if max_pos is None else int(max_pos) + 1

    created_ids: list[uuid.UUID] = []
    for item in payload.tasks:
        display_code = await allocate_next_task_display_code(db, current_user.id)
        task = Task(
            user_id=current_user.id,
            display_code=display_code,
            title=item.title,
            description=item.description,
            difficulty=item.difficulty,
            status=item.status,
            position=next_position,
            due_date=_normalize_utc(item.due_date),
            tags=item.tags,
        )
        next_position += 1
        db.add(task)
        await db.flush()
        created_ids.append(task.id)

        for idx, sub_payload in enumerate(item.subtasks):
            db.add(
                Subtask(
                    task_id=task.id,
                    text=sub_payload.text,
                    xp_reward=sub_payload.xp_reward,
                    estimated_minutes=sub_payload.estimated_minutes,
                    completed=False,
                    position=idx,
                )
            )

    await db.commit()

    saved_tasks = list(
        (
            await db.scalars(
                select(Task)
                .options(selectinload(Task.subtasks))
                .where(Task.user_id == current_user.id, Task.id.in_(created_ids))
                .order_by(Task.position.asc(), Task.created_at.asc())
            )
        ).all()
    )
    return [TaskResponse.model_validate(t) for t in saved_tasks]


@router.post("/reorder", response_model=list[TaskResponse])
async def reorder_tasks(
    payload: TaskReorderRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[TaskResponse]:
    requested_ids = [item.id for item in payload.items]
    found_tasks = list(
        (
            await db.scalars(
                select(Task)
                .options(selectinload(Task.subtasks))
                .where(
                    Task.user_id == current_user.id,
                    Task.id.in_(requested_ids),
                )
            )
        ).all()
    )
    if len(found_tasks) != len(requested_ids):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uma ou mais tarefas não foram encontradas.",
        )

    tasks_by_id = {t.id: t for t in found_tasks}
    now_utc = datetime.now(UTC)
    for item in payload.items:
        target = tasks_by_id[item.id]
        _ensure_can_mark_completed(target, item.status)
        target.position = item.position
        if item.status is not None:
            target.status = item.status
        target.updated_at = now_utc

    await db.commit()

    ordered = list(
        (
            await db.scalars(
                select(Task)
                .options(selectinload(Task.subtasks))
                .where(Task.user_id == current_user.id)
                .order_by(Task.position.asc(), Task.created_at.asc())
            )
        ).all()
    )
    return [TaskResponse.model_validate(t) for t in ordered]


@router.get("/{task_id}", response_model=TaskResponse)
async def get_task(
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)
    return TaskResponse.model_validate(task)


@router.patch("/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: uuid.UUID,
    payload: TaskUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskResponse:
    task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)
    updates = payload.model_dump(exclude_unset=True)

    if "status" in updates:
        _ensure_can_mark_completed(task, updates["status"])

    for field_name, value in updates.items():
        if field_name in _NON_NULLABLE_UPDATE_FIELDS and value is None:
            raise HTTPException(
                status_code=HTTPStatus.UNPROCESSABLE_ENTITY,
                detail=f"O campo '{field_name}' não pode ser nulo.",
            )
        if field_name == "due_date":
            value = _normalize_utc(value)
        setattr(task, field_name, value)

    if updates:
        task.updated_at = datetime.now(UTC)
        await db.commit()
        task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)

    return TaskResponse.model_validate(task)


@router.delete("/{task_id}", response_model=TaskDeleteResponse)
async def delete_task(
    task_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TaskDeleteResponse:
    task = await _fetch_owned_task(db, user_id=current_user.id, task_id=task_id)
    await db.delete(task)
    await db.commit()
    return TaskDeleteResponse(deleted_task_id=task_id)
