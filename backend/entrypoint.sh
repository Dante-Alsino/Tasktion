#!/bin/sh
# Aplica as migrações do banco antes de iniciar o processo principal.
# Defina RUN_MIGRATIONS=false para pular (ex.: ao rodar apenas os testes).
set -eu

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "[entrypoint] Aplicando migrações (alembic upgrade head)..."
  alembic upgrade head
fi

exec "$@"
