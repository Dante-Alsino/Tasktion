"""Testes unitários da matemática determinística de XP e níveis."""

import pytest

from app.services.gamification_service import (
    BASE_REQUIRED_XP,
    apply_xp_delta,
    compute_level_state,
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
