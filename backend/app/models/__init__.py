"""Importar este pacote registra todos os modelos em `Base.metadata` (necessário ao Alembic)."""

from app.models.gamification import DailyActivityLog, UserBadge
from app.models.task import Subtask, Task
from app.models.user import User, UserSettings

__all__ = [
    "DailyActivityLog",
    "Subtask",
    "Task",
    "User",
    "UserBadge",
    "UserSettings",
]
