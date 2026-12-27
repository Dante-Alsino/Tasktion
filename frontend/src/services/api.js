const TOKEN_STORAGE_KEY = 'tasktion_access_token';

const unauthorizedListeners = new Set();

export class ApiError extends Error {
  constructor({ status, detail, code = null, data = null }) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.detail = detail;
    this.data = data;
  }
}

export function getApiBaseUrl() {
  const configured = import.meta.env?.VITE_API_URL;
  const raw = typeof configured === 'string' && configured.trim() ? configured.trim() : '/api';
  return raw.replace(/\/+$/, '');
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  if (!token) {
    clearStoredToken();
    return;
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken() {
  try {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignora falha de storage em ambientes restritos
  }
}

export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized() {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

function extractErrorDetail(data, status) {
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail.trim();
  }
  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail
      .map((item) => (typeof item?.msg === 'string' ? item.msg : JSON.stringify(item)))
      .join('; ');
  }
  if (status === 401) {
    return 'Sessão expirada ou credenciais inválidas.';
  }
  if (status === 503) {
    return 'Serviço de Inteligência Artificial temporariamente indisponível.';
  }
  return `Falha na requisição (HTTP ${status}).`;
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const fullBase = `${getApiBaseUrl()}${normalizedPath}`;

  if (!params || typeof params !== 'object') {
    return fullBase;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const query = searchParams.toString();
  return query ? `${fullBase}?${query}` : fullBase;
}

function isNgrokUrl(url) {
  return /\.ngrok(?:-free)?\.(?:app|io)\b/i.test(String(url || ''));
}

export async function apiRequest(
  path,
  { method = 'GET', body, headers = {}, params, auth = true, signal } = {}
) {
  const url = buildUrl(path, params);
  const requestHeaders = { ...headers };

  if (isNgrokUrl(url) && !requestHeaders['ngrok-skip-browser-warning']) {
    requestHeaders['ngrok-skip-browser-warning'] = 'true';
  }

  if (auth) {
    const token = getStoredToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let serializedBody;
  if (body !== undefined) {
    if (body instanceof FormData) {
      serializedBody = body;
    } else {
      requestHeaders['Content-Type'] = requestHeaders['Content-Type'] || 'application/json';
      serializedBody = typeof body === 'string' ? body : JSON.stringify(body);
    }
  }

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: serializedBody,
      signal,
    });
  } catch {
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      detail: 'Não foi possível conectar ao servidor. Verifique sua conexão.',
    });
  }

  let data = null;
  if (response.status !== 204) {
    const rawText = await response.text();
    if (rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { detail: rawText };
      }
    }
  }

  if (!response.ok) {
    const detail = extractErrorDetail(data, response.status);
    const code = data?.code || (response.status === 503 ? 'AI_UNAVAILABLE' : null);

    if (response.status === 401 && auth) {
      clearStoredToken();
      notifyUnauthorized();
    }

    throw new ApiError({
      status: response.status,
      code,
      detail,
      data,
    });
  }

  return data;
}

export const api = {
  request: apiRequest,
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  patch: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PATCH', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
};

export default api;
