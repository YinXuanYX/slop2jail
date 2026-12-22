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

/** Sends a form with upload progress from 0 to 1, which fetch cannot report. */
export function uploadForm(path: string, form: FormData, onProgress: (done: number) => void, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', path);
    request.setRequestHeader('X-CSRF-Token', getCSRFToken());
    request.responseType = 'json';
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      if (request.status < 400) resolve();
      else reject(new ApiError(request.response?.error ?? `Upload failed (${request.status})`, request.status, request.response));
    };
    request.onerror = () => reject(new ApiError('The connection dropped during the upload. Nothing was sent.', 0, null, true));
    request.onabort = () => reject(new ApiError('Upload cancelled.', 0));
    signal.addEventListener('abort', () => request.abort());
    request.send(form);
  });
}
