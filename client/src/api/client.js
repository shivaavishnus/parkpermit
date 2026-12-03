const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api';

/** Mirrors the server's `{ error: { code, message, details } }` shape (see server/src/errors.js). */
export class ApiRequestError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, { method = 'GET', body, query } = {}) {
  // API_URL may be absolute (local dev) or relative, e.g. '/api' when served behind CloudFront.
  const url = new URL(`${API_URL}${path}`, window.location.origin);
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
  }

  const isFormData = body instanceof FormData;
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
    body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;

  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiRequestError(
      res.status,
      err.code ?? 'INTERNAL',
      err.message ?? 'Something went wrong. Try again.',
      err.details,
    );
  }
  return data;
}

export const apiGet = (path, query) => request(path, { query });
export const apiPost = (path, body, query) => request(path, { method: 'POST', body, query });
