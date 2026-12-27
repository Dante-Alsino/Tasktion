"""Motor determinístico de gamificação: níveis, ofensiva (streak), logs diários e conquistas."""

import uuid
from collections.abc import Sequence, Set as AbstractSet
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.gamification import DailyActivityLog, UserBadge
from app.models.task import Subtask, Task
from app.models.user import User, UserSettings
from app.schemas.gamification import (
    BadgeCatalogItemResponse,
    DailyActivityPoint,
    UnlockedBadgeResponse,
    UserAnalyticsResponse,
    UserStatsResponse,
)
from app.schemas.task import QUICK_WIN_MAX_MINUTES, TaskStatus

BASE_REQUIRED_XP = 150
LEVEL_GROWTH_FACTOR = 1.5
FOCUS_XP_BONUS_RATE = 0.15
DEFAULT_TIMEZONE = "America/Sao_Paulo"


@dataclass(frozen=True, slots=True)
class LevelState:
    """Representação derivada do nível atual a partir de `total_xp`."""

    level: int
    xp: int
    required_xp: int
    total_xp: int
    xp_to_next_level: int
    progress_percent: int


@dataclass(frozen=True, slots=True)
class StreakState:
    """Resultado determinístico da transição de ofensiva diária."""

    streak: int
    record_streak: int
    last_activity_date: date


@dataclass(frozen=True, slots=True)
class BadgeSpec:
    """Definição estática de uma conquista do catálogo."""

    code: str
    title: str
    description: str
    icon: str


@dataclass(frozen=True, slots=True)
class GamificationToggleOutcome:
    """Resumo de mutação de gamificação após marcar/desmarcar uma subtarefa."""

    previous_level: int
    new_level: int
    leveled_up: bool
    newly_unlocked_badges: list[UnlockedBadgeResponse]


BADGE_CATALOG: tuple[BadgeSpec, ...] = (
    BadgeSpec(
        code="first_step",
        title="Primeiro Passo",
        description="Concluiu sua primeira subtarefa.",
        icon="bolt",
    ),
    BadgeSpec(
        code="first_task_completed",
        title="Primeiro Objetivo Concluído",
        description="Concluiu 100% de uma tarefa pela primeira vez.",
        icon="task_alt",
    ),
    BadgeSpec(
        code="quick_win_starter",
        title="Vitória Rápida",
        description="Concluiu um passo rápido de até 5 minutos.",
        icon="flash_on",
    ),
    BadgeSpec(
        code="streak_3",
        title="Ritmo Constante",
        description="Manteve 3 dias seguidos de ofensiva.",
        icon="local_fire_department",
    ),
    BadgeSpec(
        code="streak_7",
        title="7 Dias de Ofensiva",
        description="Manteve 7 dias seguidos de ofensiva.",
        icon="whatshot",
    ),
    BadgeSpec(
        code="hard_task_master",
        title="Mestre das Tarefas Demoradas",
        description="Concluiu uma tarefa de dificuldade Demorado.",
        icon="workspace_premium",
    ),
    BadgeSpec(
        code="xp_500",
        title="Caçador de XP",
        description="Acumulou 500 XP totais.",
        icon="military_tech",
    ),
    BadgeSpec(
        code="focus_initiate",
        title="Foco Absoluto",
        description="Concluiu um passo dentro de uma sessão do Modo Foco.",
        icon="psychology",
    ),
)

BADGE_BY_CODE: dict[str, BadgeSpec] = {spec.code: spec for spec in BADGE_CATALOG}


def current_activity_date_in_timezone(
    timezone_name: str | None = None,
    *,
    now_utc: datetime | None = None,
) -> date:
    """Converte o instante UTC para a data local do fuso IANA do usuário (padrão America/Sao_Paulo)."""
    tz_key = (timezone_name or DEFAULT_TIMEZONE).strip() or DEFAULT_TIMEZONE
    try:
        tz = ZoneInfo(tz_key)
    except (ZoneInfoNotFoundError, KeyError, ValueError):
        tz = ZoneInfo(DEFAULT_TIMEZONE)
    instant = now_utc if now_utc is not None else datetime.now(UTC)
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=UTC)
    return instant.astimezone(tz).date()


def current_activity_date() -> date:
    """Data local padrão (isolada para permitir simulação determinística de dias nos testes)."""
    return current_activity_date_in_timezone(DEFAULT_TIMEZONE)


_DEFAULT_CURRENT_ACTIVITY_DATE = current_activity_date


async def resolve_user_activity_date(db: AsyncSession, user_id: uuid.UUID) -> date:
    """Resolve a data corrente considerando o fuso horário configurado pelo usuário.

    Mantém compatibilidade com testes que sobrescrevem `current_activity_date` via monkeypatch.
    """
    if current_activity_date is not _DEFAULT_CURRENT_ACTIVITY_DATE:
        return current_activity_date()
    tz_name = await db.scalar(
        select(UserSettings.timezone).where(UserSettings.user_id == user_id)
    )
    return current_activity_date_in_timezone(tz_name)


def apply_xp_delta(current_total_xp: int, delta: int) -> int:
    """Aplica ganho ou estorno de XP garantindo que `total_xp` nunca fique negativo."""
    return max(0, current_total_xp + delta)


def compute_focus_bonus_xp(base_xp: int) -> tuple[int, int]:
    """Calcula `(bonus_xp, total_xp_awarded)` aplicando `+15% XP` arredondado no Modo Foco."""
    safe_base = max(0, int(base_xp))
    bonus = round(safe_base * FOCUS_XP_BONUS_RATE)
    return bonus, safe_base + bonus


def compute_level_state(total_xp: int) -> LevelState:
    """Deriva nível, XP no nível atual e meta do próximo nível a partir de `total_xp`.

    Manter `total_xp` como fonte única da verdade evita dessincronização entre nível e XP
    (ex.: subir infinitamente ao marcar e desmarcar a mesma subtarefa no limite do nível).
    """
    if total_xp < 0:
        raise ValueError("total_xp não pode ser negativo")

    level = 1
    remaining_xp = total_xp
    required_xp = BASE_REQUIRED_XP

    while remaining_xp >= required_xp:
        remaining_xp -= required_xp
        level += 1
        required_xp = int(required_xp * LEVEL_GROWTH_FACTOR)

    xp_to_next_level = required_xp - remaining_xp
    progress_percent = min(100, round((remaining_xp / required_xp) * 100))

    return LevelState(
        level=level,
        xp=remaining_xp,
        required_xp=required_xp,
        total_xp=total_xp,
        xp_to_next_level=xp_to_next_level,
        progress_percent=progress_percent,
    )


def compute_streak_transition(
    *,
    current_streak: int,
    current_record: int,
    last_activity_date: date | None,
    activity_date: date,
) -> StreakState:
    """Calcula a nova ofensiva (`streak`) e recorde (`record_streak`) em uma atividade produtiva."""
    if current_streak < 0 or current_record < 0:
        raise ValueError("streak e record_streak não podem ser negativos")

    if last_activity_date is None:
        return StreakState(
            streak=1,
            record_streak=max(current_record, 1),
            last_activity_date=activity_date,
        )

    if activity_date < last_activity_date:
        return StreakState(
            streak=current_streak,
            record_streak=max(current_record, current_streak),
            last_activity_date=last_activity_date,
        )

    delta_days = (activity_date - last_activity_date).days
    if delta_days == 0:
        new_streak = max(1, current_streak)
    elif delta_days == 1:
        new_streak = current_streak + 1
    else:
        new_streak = 1

    return StreakState(
        streak=new_streak,
        record_streak=max(current_record, new_streak),
        last_activity_date=activity_date,
    )


def compute_parent_task_status(subtasks: Sequence[Any]) -> TaskStatus:
    """Deriva o status da tarefa pai a partir do estado de conclusão de suas subtarefas."""
    if not subtasks:
        return "A Fazer"
    completed_flags = [bool(s.completed) for s in subtasks]
    if all(completed_flags):
        return "Concluído"
    if any(completed_flags):
        return "Em Andamento"
    return "A Fazer"


def evaluate_eligible_badge_codes(
    *,
    total_xp: int,
    streak: int,
    completed_subtask: bool = False,
    quick_win_completed: bool = False,
    task_completed: bool = False,
    completed_task_difficulty: str | None = None,
    focus_completed: bool = False,
    already_unlocked: AbstractSet[str] = frozenset(),
) -> list[str]:
    """Retorna apenas os códigos de badges recém-elegíveis (idempotente contra `already_unlocked`)."""
    candidates: list[str] = []

    if completed_subtask:
        candidates.append("first_step")
    if task_completed:
        candidates.append("first_task_completed")
        if completed_task_difficulty == "Demorado":
            candidates.append("hard_task_master")
    if quick_win_completed:
        candidates.append("quick_win_starter")
    if streak >= 3:
        candidates.append("streak_3")
    if streak >= 7:
        candidates.append("streak_7")
    if total_xp >= 500:
        candidates.append("xp_500")
    if focus_completed:
        candidates.append("focus_initiate")

    return [code for code in candidates if code not in already_unlocked]


async def get_or_create_daily_log(
    db: AsyncSession,
    user_id: uuid.UUID,
    activity_date: date,
) -> DailyActivityLog:
    """Obtém ou instancia o registro diário do usuário sem realizar commit."""
    log = await db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == user_id,
            DailyActivityLog.activity_date == activity_date,
        )
    )
    if log is None:
        log = DailyActivityLog(
            user_id=user_id,
            activity_date=activity_date,
            xp_earned=0,
            subtasks_completed=0,
            tasks_completed=0,
            focus_sessions=0,
        )
        db.add(log)
        await db.flush()
    return log


async def record_subtask_toggle(
    db: AsyncSession,
    *,
    user: User,
    task: Task,
    subtask: Subtask,
    new_completed: bool,
    xp_override: int | None = None,
    is_focus_session: bool = False,
    activity_date: date | None = None,
) -> GamificationToggleOutcome:
    """Aplica ganho/estorno de XP, streak, status da tarefa pai, log diário e badges na sessão atual."""
    today = activity_date or await resolve_user_activity_date(db, user.id)
    prev_level = compute_level_state(user.total_xp).level

    if subtask.completed == new_completed:
        return GamificationToggleOutcome(
            previous_level=prev_level,
            new_level=prev_level,
            leveled_up=False,
            newly_unlocked_badges=[],
        )

    prev_task_status = task.status
    subtask.completed = new_completed
    subtask.completed_at = datetime.now(UTC) if new_completed else None
    task.status = compute_parent_task_status(task.subtasks)

    reward = xp_override if xp_override is not None else subtask.xp_reward
    log = await get_or_create_daily_log(db, user.id, today)
    newly_unlocked: list[UnlockedBadgeResponse] = []

    if new_completed:
        subtask.awarded_xp = reward
        user.total_xp = apply_xp_delta(user.total_xp, reward)
        log.xp_earned += reward
        log.subtasks_completed += 1

        task_just_completed = prev_task_status != "Concluído" and task.status == "Concluído"
        if task_just_completed:
            log.tasks_completed += 1
        if is_focus_session:
            log.focus_sessions += 1

        streak_state = compute_streak_transition(
            current_streak=user.streak,
            current_record=user.record_streak,
            last_activity_date=user.last_activity_date,
            activity_date=today,
        )
        user.streak = streak_state.streak
        user.record_streak = streak_state.record_streak
        user.last_activity_date = streak_state.last_activity_date

        existing_codes = set(
            (
                await db.scalars(
                    select(UserBadge.badge_code).where(UserBadge.user_id == user.id)
                )
            ).all()
        )
        is_quick_win = (
            subtask.estimated_minutes is not None
            and subtask.estimated_minutes <= QUICK_WIN_MAX_MINUTES
        )
        new_codes = evaluate_eligible_badge_codes(
            total_xp=user.total_xp,
            streak=user.streak,
            completed_subtask=True,
            quick_win_completed=is_quick_win,
            task_completed=task_just_completed,
            completed_task_difficulty=task.difficulty if task_just_completed else None,
            focus_completed=is_focus_session,
            already_unlocked=existing_codes,
        )
        now_ts = datetime.now(UTC)
        for code in new_codes:
            db.add(UserBadge(user_id=user.id, badge_code=code, unlocked_at=now_ts))
            spec = BADGE_BY_CODE[code]
            newly_unlocked.append(
                UnlockedBadgeResponse(
                    code=spec.code,
                    title=spec.title,
                    description=spec.description,
                    icon=spec.icon,
                    unlocked_at=now_ts,
                )
            )
    else:
        reverted_xp = subtask.awarded_xp if subtask.awarded_xp is not None else reward
        subtask.awarded_xp = None
        user.total_xp = apply_xp_delta(user.total_xp, -reverted_xp)
        log.xp_earned -= reverted_xp
        log.subtasks_completed -= 1
        if prev_task_status == "Concluído" and task.status != "Concluído":
            log.tasks_completed -= 1

    await db.flush()
    new_level = compute_level_state(user.total_xp).level
    return GamificationToggleOutcome(
        previous_level=prev_level,
        new_level=new_level,
        leveled_up=new_level > prev_level,
        newly_unlocked_badges=newly_unlocked,
    )


async def revert_deleted_subtask_and_recompute_parent(
    db: AsyncSession,
    *,
    user: User,
    task: Task,
    subtask: Subtask,
    remaining_subtasks: Sequence[Subtask],
    activity_date: date | None = None,
) -> None:
    """Estorna XP/log se a subtarefa excluída estava concluída e recalcula o status da tarefa pai."""
    prev_task_status = task.status
    task.status = compute_parent_task_status(remaining_subtasks)

    if subtask.completed:
        today = activity_date or await resolve_user_activity_date(db, user.id)
        reverted_xp = subtask.awarded_xp if subtask.awarded_xp is not None else subtask.xp_reward
        user.total_xp = apply_xp_delta(user.total_xp, -reverted_xp)
        log = await get_or_create_daily_log(db, user.id, today)
        log.xp_earned -= reverted_xp
        log.subtasks_completed -= 1
        if prev_task_status == "Concluído" and task.status != "Concluído":
            log.tasks_completed -= 1


async def build_user_stats(
    db: AsyncSession,
    user: User,
    *,
    activity_date: date | None = None,
) -> UserStatsResponse:
    """Monta o resumo completo de gamificação do usuário autenticado na data informada."""
    today = activity_date or await resolve_user_activity_date(db, user.id)
    level_state = compute_level_state(user.total_xp)

    log = await db.scalar(
        select(DailyActivityLog).where(
            DailyActivityLog.user_id == user.id,
            DailyActivityLog.activity_date == today,
        )
    )
    today_xp = max(0, log.xp_earned) if log is not None else 0
    today_subtasks = max(0, log.subtasks_completed) if log is not None else 0
    today_tasks = max(0, log.tasks_completed) if log is not None else 0
    focus_sessions_today = max(0, log.focus_sessions) if log is not None else 0

    active_tasks = int(
        await db.scalar(
            select(func.count())
            .select_from(Task)
            .where(Task.user_id == user.id, Task.status != "Concluído")
        )
        or 0
    )

    return UserStatsResponse(
        level=level_state.level,
        xp=level_state.xp,
        required_xp=level_state.required_xp,
        total_xp=level_state.total_xp,
        xp_to_next_level=level_state.xp_to_next_level,
        progress_percent=level_state.progress_percent,
        streak=user.streak,
        record_streak=user.record_streak,
        today_xp=today_xp,
        today_subtasks=today_subtasks,
        today_tasks=today_tasks,
        total_tasks_to_do_today=active_tasks + today_tasks,
        focus_sessions_today=focus_sessions_today,
    )


async def build_user_analytics(
    db: AsyncSession,
    user: User,
    *,
    days: int = 30,
    activity_date: date | None = None,
) -> UserAnalyticsResponse:
    """Constrói o painel analítico (séries densas de 7/30 dias, metas e catálogo de badges)."""
    today = activity_date or await resolve_user_activity_date(db, user.id)
    start_day = today - timedelta(days=days - 1)

    user_stats = await build_user_stats(db, user, activity_date=today)
    user_settings = await db.get(UserSettings, user.id)
    daily_xp_goal = user_settings.daily_xp_goal if user_settings is not None else 100
    daily_tasks_goal = user_settings.daily_tasks_goal if user_settings is not None else 3

    period_logs = list(
        (
            await db.scalars(
                select(DailyActivityLog)
                .where(
                    DailyActivityLog.user_id == user.id,
                    DailyActivityLog.activity_date >= start_day,
                    DailyActivityLog.activity_date <= today,
                )
                .order_by(DailyActivityLog.activity_date.asc())
            )
        ).all()
    )
    logs_by_date = {log.activity_date: log for log in period_logs}

    dense_series: list[DailyActivityPoint] = []
    for offset in range(days):
        day = start_day + timedelta(days=offset)
        log = logs_by_date.get(day)
        dense_series.append(
            DailyActivityPoint(
                activity_date=day,
                xp_earned=max(0, log.xp_earned) if log is not None else 0,
                subtasks_completed=max(0, log.subtasks_completed) if log is not None else 0,
                tasks_completed=max(0, log.tasks_completed) if log is not None else 0,
                focus_sessions=max(0, log.focus_sessions) if log is not None else 0,
            )
        )

    totals_row = (
        await db.execute(
            select(
                func.coalesce(func.sum(DailyActivityLog.focus_sessions), 0),
                func.coalesce(func.sum(DailyActivityLog.subtasks_completed), 0),
                func.coalesce(func.sum(DailyActivityLog.tasks_completed), 0),
            ).where(DailyActivityLog.user_id == user.id)
        )
    ).one()

    unlocked_rows = list(
        (
            await db.scalars(
                select(UserBadge).where(UserBadge.user_id == user.id)
            )
        ).all()
    )
    unlocked_by_code = {row.badge_code: row.unlocked_at for row in unlocked_rows}

    badges = [
        BadgeCatalogItemResponse(
            code=spec.code,
            title=spec.title,
            description=spec.description,
            icon=spec.icon,
            unlocked=spec.code in unlocked_by_code,
            unlocked_at=unlocked_by_code.get(spec.code),
        )
        for spec in BADGE_CATALOG
    ]

    daily_xp_pct = min(100, round((user_stats.today_xp / max(1, daily_xp_goal)) * 100))
    daily_tasks_pct = min(100, round((user_stats.today_tasks / max(1, daily_tasks_goal)) * 100))

    return UserAnalyticsResponse(
        user_stats=user_stats,
        daily_xp_goal=daily_xp_goal,
        daily_tasks_goal=daily_tasks_goal,
        daily_xp_progress_percent=daily_xp_pct,
        daily_tasks_progress_percent=daily_tasks_pct,
        total_focus_sessions=max(0, int(totals_row[0] or 0)),
        total_subtasks_completed=max(0, int(totals_row[1] or 0)),
        total_tasks_completed=max(0, int(totals_row[2] or 0)),
        last_7_days=dense_series[-7:],
        last_30_days=dense_series,
        badges=badges,
    )
