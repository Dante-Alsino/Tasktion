import { beforeEach, describe, expect, it, vi } from 'vitest';
import api, {
  ApiError,
  clearStoredToken,
  getStoredToken,
  onUnauthorized,
  setStoredToken,
} from '../../services/api';

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api service client', () => {
  beforeEach(() => {
    clearStoredToken();
  });

  it('attaches Bearer token when stored and serializes query params', async () => {
    setStoredToken('jwt-token-123');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(200, [{ id: '1', title: 'Teste' }]));

    const result = await api.get('/tasks', {
      params: { difficulty: 'Demorado', overdue: true, ignored: '' },
    });

    expect(result).toEqual([{ id: '1', title: 'Teste' }]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toContain('/tasks?difficulty=Demorado&overdue=true');
    expect(calledUrl).not.toContain('ignored=');
    expect(calledInit.headers.Authorization).toBe('Bearer jwt-token-123');
  });

  it.each([
    [400, { detail: 'Requisição inválida no payload.' }, null],
    [500, { detail: 'Erro interno inesperado.' }, null],
    [503, { code: 'AI_UNAVAILABLE', detail: 'Provedor Groq indisponível.' }, 'AI_UNAVAILABLE'],
  ])(
    'throws typed ApiError on HTTP %i exposing backend detail message',
    async (status, payload, expectedCode) => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(jsonResponse(status, payload));

      let caughtError = null;
      try {
        await api.post('/ai/breakdown', { task_text: 'Estudar' });
      } catch (err) {
        caughtError = err;
      }

      expect(caughtError).toBeInstanceOf(ApiError);
      expect(caughtError.status).toBe(status);
      expect(caughtError.detail).toBe(payload.detail);
      expect(caughtError.message).toBe(payload.detail);
      expect(caughtError.code).toBe(expectedCode);
    }
  );

  it('clears token and notifies onUnauthorized listeners on authenticated 401', async () => {
    setStoredToken('expired-jwt');
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse(401, { detail: 'Token inválido ou expirado.' })
    );

    await expect(api.get('/auth/me')).rejects.toMatchObject({
      status: 401,
      detail: 'Token inválido ou expirado.',
    });

    expect(getStoredToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('wraps network failures in ApiError with NETWORK_ERROR code', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await expect(api.get('/tasks')).rejects.toMatchObject({
      name: 'ApiError',
      status: 0,
      code: 'NETWORK_ERROR',
    });
  });

  it('adds ngrok-skip-browser-warning header automatically when targeting an ngrok URL', async () => {
    vi.stubEnv('VITE_API_URL', 'https://dante-tasktion.ngrok-free.app/api');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }));

    try {
      await api.get('/health', { auth: false });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [, init] = fetchSpy.mock.calls[0];
      expect(init.headers['ngrok-skip-browser-warning']).toBe('true');
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
