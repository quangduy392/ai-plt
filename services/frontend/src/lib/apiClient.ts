import { useAuthStore } from '@/stores/authStore';

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8000';

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class AuthError extends ApiError {
  constructor(message = 'Unauthorized') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class NotFoundError extends ApiError {
  constructor(resource = 'Resource') {
    super(404, 'NOT_FOUND', `${resource} not found`);
  }
}

let refreshPromise: Promise<string> | null = null;

async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    const { refreshToken, setTokens, clearAuth } = useAuthStore.getState();
    if (!refreshToken) throw new AuthError();
    const res = await fetch(`${BASE_URL}/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!res.ok) {
      clearAuth();
      throw new AuthError();
    }
    const data = await res.json();
    setTokens(data.access_token, data.refresh_token ?? refreshToken);
    return data.access_token as string;
  })().finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

type FetchOptions = RequestInit & { retry?: boolean; skipAuth?: boolean };

async function apiFetch<T>(path: string, options: FetchOptions = {}): Promise<T> {
  const { retry = false, skipAuth = false, ...fetchOptions } = options;
  const { accessToken } = useAuthStore.getState();
  const headers = new Headers(fetchOptions.headers as HeadersInit | undefined);

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (!skipAuth && accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  const res = await fetch(`${BASE_URL}${path}`, { ...fetchOptions, headers });

  if (res.status === 401 && !retry && !skipAuth) {
    const newToken = await refreshAccessToken();
    headers.set('Authorization', `Bearer ${newToken}`);
    return apiFetch<T>(path, {
      ...options,
      headers: Object.fromEntries(headers.entries()),
      retry: true,
    });
  }

  if (!res.ok) {
    let body: Record<string, unknown> | null = null;
    try {
      body = await res.json();
    } catch {
      // ignore parse error
    }
    const errorBody = body as {
      error?: { message?: string; code?: string };
      detail?: string;
    } | null;
    const msg =
      errorBody?.error?.message || errorBody?.detail || `HTTP ${res.status}`;
    const code = errorBody?.error?.code || 'UNKNOWN';
    if (res.status === 401) throw new AuthError(msg);
    if (res.status === 404) throw new NotFoundError();
    throw new ApiError(res.status, code, msg);
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string, init?: RequestInit) =>
    apiFetch<T>(path, { method: 'GET', ...init }),
  post: <T>(path: string, body: unknown, init?: RequestInit) =>
    apiFetch<T>(path, {
      method: 'POST',
      body: JSON.stringify(body),
      ...init,
    }),
  put: <T>(path: string, body: unknown, init?: RequestInit) =>
    apiFetch<T>(path, {
      method: 'PUT',
      body: JSON.stringify(body),
      ...init,
    }),
  patch: <T>(path: string, body: unknown, init?: RequestInit) =>
    apiFetch<T>(path, {
      method: 'PATCH',
      body: JSON.stringify(body),
      ...init,
    }),
  delete: <T = void>(path: string, init?: RequestInit) =>
    apiFetch<T>(path, { method: 'DELETE', ...init }),
};
