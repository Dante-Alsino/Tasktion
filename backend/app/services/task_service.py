"""Operações transacionais auxiliares de tarefas."""

import uuid

from sqlalchemy import update
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User


async def allocate_next_task_display_code(db: AsyncSession, user_id: uuid.UUID) -> str:
    """Incrementa `users.task_seq_counter` atomicamente no banco e retorna o próximo `TSK-XXX`.

    O `UPDATE ... RETURNING` utiliza lock de linha no PostgreSQL, impedindo colisões de
    `display_code` quando múltiplas requisições simultâneas criam tarefas para o mesmo usuário.
    """
    next_seq = await db.scalar(
        update(User)
        .where(User.id == user_id)
        .values(task_seq_counter=User.task_seq_counter + 1)
        .returning(User.task_seq_counter)
        .execution_options(synchronize_session=False)
    )
    if next_seq is None:
        raise ValueError(f"Usuário {user_id} não encontrado ao alocar display_code.")
    return f"TSK-{int(next_seq):03d}"
