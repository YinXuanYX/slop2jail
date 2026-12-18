let csrfTokenMemory = '';

export function setCSRFToken(token: string) {
  csrfTokenMemory = token;
}

export function getCSRFToken(): string {
  if (csrfTokenMemory) return csrfTokenMemory;
  const match = document.cookie.match(/(?:^|;\s*)facet_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : '';
}

export class ApiError extends Error {
  status: number;
  data: any;
  isOffline: boolean;

  constructor(message: string, status: number, data?: any, isOffline = false) {
    super(message);
    this.status = status;
    this.data = data;
    this.isOffline = isOffline;
  }
}

export async function apiFetch<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});
  if (!(init.body instanceof FormData) && init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = getCSRFToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  let resp: Response;
  try {
    resp = await fetch(path, {
      ...init,
      method,
      headers,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(
      'Unable to reach the server. Your draft is safe — reconnect to save changes.',
      0,
      null,
      true,
    );
  }

  const contentType = resp.headers.get('Content-Type') || '';
  let data: any = null;
  if (contentType.includes('application/json')) {
    try {
      data = await resp.json();
    } catch {
      data = null;
    }
  }

  if (!resp.ok) {
    const msg =
      (data && typeof data.error === 'string' && data.error) ||
      (resp.status === 401
        ? 'Your session has ended. Please sign in again.'
        : resp.status === 403
          ? 'You do not have permission for this action.'
          : `Request failed (${resp.status})`);
    throw new ApiError(msg, resp.status, data, false);
  }

  if (data && typeof data.csrfToken === 'string' && data.csrfToken) {
    setCSRFToken(data.csrfToken);
  }
  return data as T;
}
