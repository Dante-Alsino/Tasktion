"""Funções puras e determinísticas de gamificação (XP e progressão de níveis)."""

from dataclasses import dataclass

BASE_REQUIRED_XP = 150
LEVEL_GROWTH_FACTOR = 1.5


@dataclass(frozen=True, slots=True)
class LevelState:
    """Representação derivada do nível atual a partir de `total_xp`."""

    level: int
    xp: int
    required_xp: int
    total_xp: int
    xp_to_next_level: int
    progress_percent: int


def apply_xp_delta(current_total_xp: int, delta: int) -> int:
    """Aplica ganho ou estorno de XP garantindo que `total_xp` nunca fique negativo."""
    return max(0, current_total_xp + delta)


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
