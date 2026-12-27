"""Rate limiting leve em memória (janela deslizante) para rotas sensíveis (`/api/auth/*` e `/api/ai/*`)."""

import math
import time
from collections import defaultdict, deque
from collections.abc import Callable, Coroutine
from typing import Any

from fastapi import HTTPException, Request, status

from app.core.config import get_settings


class SlidingWindowRateLimiter:
    """Limitador simples por chave `(scope, client_id)` em janela deslizante."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str, *, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - window_seconds
        bucket = self._hits[key]

        while bucket and bucket[0] <= cutoff:
            bucket.popleft()

        if len(bucket) >= max_requests:
            retry_after = max(1, math.ceil(window_seconds - (now - bucket[0])))
            return False, retry_after

        bucket.append(now)
        return True, 0

    def reset(self) -> None:
        self._hits.clear()


rate_limiter = SlidingWindowRateLimiter()


def _extract_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_hop = forwarded.split(",")[0].strip()
        if first_hop:
            return first_hop
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def rate_limit(
    scope: str,
    *,
    max_requests: int,
    window_seconds: int = 60,
) -> Callable[[Request], Coroutine[Any, Any, None]]:
    """Cria uma dependência FastAPI que retorna `429 Too Many Requests` ao exceder o limite."""

    async def _dependency(request: Request) -> None:
        cfg = get_settings()
        if not cfg.RATE_LIMIT_ENABLED or cfg.ENVIRONMENT == "test":
            return

        client_id = _extract_client_ip(request)
        allowed, retry_after = rate_limiter.check(
            f"{scope}:{client_id}",
            max_requests=max_requests,
            window_seconds=window_seconds,
        )
        if not allowed:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Muitas requisições em pouco tempo. Aguarde alguns segundos e tente novamente.",
                headers={"Retry-After": str(retry_after)},
            )

    return _dependency
