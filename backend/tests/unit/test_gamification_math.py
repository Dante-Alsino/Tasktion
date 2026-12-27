"""Testes unitários da matemática determinística de XP, níveis, streak, status pai e badges."""

from datetime import UTC, date, datetime, timedelta
from types import SimpleNamespace

import pytest

from app.services.gamification_service import (
    BASE_REQUIRED_XP,
    apply_xp_delta,
    compute_level_state,
    compute_parent_task_status,
    compute_streak_transition,
    current_activity_date_in_timezone,
    evaluate_eligible_badge_codes,
)

pytestmark = pytest.mark.unit


@pytest.mark.parametrize(
    ("total_xp", "expected_level", "expected_xp", "expected_required"),
    [
        (0, 1, 0, BASE_REQUIRED_XP),
        (149, 1, 149, 150),
        (150, 2, 0, 225),
        (170, 2, 20, 225),
        (374, 2, 224, 225),
        (375, 3, 0, 337),
        (712, 4, 0, 505),
    ],
)
def test_compute_level_state_thresholds(
    total_xp: int,
    expected_level: int,
    expected_xp: int,
    expected_required: int,
) -> None:
    state = compute_level_state(total_xp)
    assert state.level == expected_level
    assert state.xp == expected_xp
    assert state.required_xp == expected_required
    assert state.total_xp == total_xp
    assert state.xp_to_next_level == expected_required - expected_xp


def test_compute_level_state_rejects_negative_total_xp() -> None:
    with pytest.raises(ValueError, match="negativo"):
        compute_level_state(-1)


def test_apply_xp_delta_never_goes_below_zero() -> None:
    assert apply_xp_delta(0, -25) == 0
    assert apply_xp_delta(15, -50) == 0
    assert apply_xp_delta(140, 20) == 160


def test_toggle_subtask_repeatedly_across_level_boundary_cannot_farm_xp() -> None:
    """Prova anti-exploit: marcar e desmarcar repetidamente no limiar devolve o mesmo estado."""
    total_xp = 140
    reward = 20

    for _ in range(50):
        total_xp = apply_xp_delta(total_xp, reward)
        up_state = compute_level_state(total_xp)
        assert up_state.level == 2
        assert up_state.xp == 10

        total_xp = apply_xp_delta(total_xp, -reward)
        down_state = compute_level_state(total_xp)
        assert down_state.level == 1
        assert down_state.xp == 140
        assert down_state.required_xp == 150

    assert total_xp == 140


def test_progress_percent_bounds() -> None:
    assert compute_level_state(0).progress_percent == 0
    assert compute_level_state(75).progress_percent == 50
    assert compute_level_state(149).progress_percent == 99
    assert compute_level_state(150).progress_percent == 0


def test_streak_consecutive_days_same_day_and_reset_preserving_record() -> None:
    d0 = date(2026, 12, 10)
    # Dia 1
    s1 = compute_streak_transition(
        current_streak=0, current_record=0, last_activity_date=None, activity_date=d0
    )
    assert (s1.streak, s1.record_streak, s1.last_activity_date) == (1, 1, d0)

    # Outra atividade no mesmo dia mantém streak == 1
    s1_same = compute_streak_transition(
        current_streak=s1.streak,
        current_record=s1.record_streak,
        last_activity_date=s1.last_activity_date,
        activity_date=d0,
    )
    assert (s1_same.streak, s1_same.record_streak) == (1, 1)

    # Dias consecutivos D+1 e D+2 -> streak == 3, record == 3
    s2 = compute_streak_transition(
        current_streak=s1_same.streak,
        current_record=s1_same.record_streak,
        last_activity_date=s1_same.last_activity_date,
        activity_date=d0 + timedelta(days=1),
    )
    assert (s2.streak, s2.record_streak) == (2, 2)

    s3 = compute_streak_transition(
        current_streak=s2.streak,
        current_record=s2.record_streak,
        last_activity_date=s2.last_activity_date,
        activity_date=d0 + timedelta(days=2),
    )
    assert (s3.streak, s3.record_streak) == (3, 3)

    # Hiato de 2 dias sem atividade (salto de D+2 para D+5): streak volta para 1, record fica 3
    after_gap = compute_streak_transition(
        current_streak=s3.streak,
        current_record=s3.record_streak,
        last_activity_date=s3.last_activity_date,
        activity_date=d0 + timedelta(days=5),
    )
    assert after_gap.streak == 1
    assert after_gap.record_streak == 3


def test_streak_rejects_negative_inputs() -> None:
    with pytest.raises(ValueError, match="negativos"):
        compute_streak_transition(
            current_streak=-1,
            current_record=0,
            last_activity_date=None,
            activity_date=date(2026, 12, 10),
        )


def test_compute_parent_task_status_handles_empty_partial_and_full() -> None:
    sub = lambda done: SimpleNamespace(completed=done)  # noqa: E731

    assert compute_parent_task_status([]) == "A Fazer"
    assert compute_parent_task_status([sub(False), sub(False)]) == "A Fazer"
    assert compute_parent_task_status([sub(True), sub(False), sub(False)]) == "Em Andamento"
    assert compute_parent_task_status([sub(True), sub(True), sub(True)]) == "Concluído"


def test_evaluate_eligible_badge_codes_is_idempotent() -> None:
    first = evaluate_eligible_badge_codes(
        total_xp=520,
        streak=7,
        completed_subtask=True,
        quick_win_completed=True,
        task_completed=True,
        completed_task_difficulty="Demorado",
        focus_completed=True,
    )
    assert first == [
        "first_step",
        "first_task_completed",
        "hard_task_master",
        "quick_win_starter",
        "streak_3",
        "streak_7",
        "xp_500",
        "focus_initiate",
    ]

    # Chamada subsequente com os mesmos códigos já desbloqueados não retorna duplicatas
    repeated = evaluate_eligible_badge_codes(
        total_xp=550,
        streak=8,
        completed_subtask=True,
        quick_win_completed=True,
        task_completed=True,
        completed_task_difficulty="Demorado",
        focus_completed=True,
        already_unlocked=set(first),
    )
    assert repeated == []


def test_current_activity_date_in_timezone_respects_user_midnight_boundary() -> None:
    # 2026-12-28 01:30 UTC corresponde a 2026-12-27 22:30 em America/Sao_Paulo (UTC-3)
    late_night_brt_in_utc = datetime(2026, 12, 28, 1, 30, tzinfo=UTC)

    assert current_activity_date_in_timezone("America/Sao_Paulo", now_utc=late_night_brt_in_utc) == date(
        2026, 12, 27
    )
    assert current_activity_date_in_timezone("UTC", now_utc=late_night_brt_in_utc) == date(
        2026, 12, 28
    )
    # Fuso inválido faz fallback seguro para America/Sao_Paulo
    assert current_activity_date_in_timezone("Mars/Olympus", now_utc=late_night_brt_in_utc) == date(
        2026, 12, 27
    )
