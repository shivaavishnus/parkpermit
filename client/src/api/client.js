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
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'include',
      headers: isFormData ? undefined : { 'Content-Type': 'application/json' },
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK', NETWORK_MESSAGE);
  }

  const text = await res.text();
  const data = parseJson(text);

  if (!res.ok) {
    const err = data?.error ?? {};
    throw new ApiRequestError(
      res.status,
      err.code ?? (res.status === 403 && !text ? 'BLOCKED' : 'INTERNAL'),
      err.message ?? fallbackMessage(res.status, Boolean(text)),
      err.details,
    );
  }
  return data;
}

const NETWORK_MESSAGE = "Can't reach the ParkPermit server. Check your connection and try again.";

/** Error pages from proxies (HTML, empty bodies) are not JSON; never let parsing hide the status. */
function parseJson(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * A message for errors that did not come from the API itself. An empty 403 is what a network
 * access rule in front of the API returns (for example an organisation IP allowlist on
 * CloudFront), so say that instead of a generic failure.
 */
export function fallbackMessage(status, hasBody) {
  if (status === 403 && !hasBody) {
    return "The ParkPermit API can't be reached from this network: an access rule blocked the request. Try from your organisation's network or VPN, or contact your administrator.";
  }
  if (status >= 500) return `The server had a problem (HTTP ${status}). Try again in a moment.`;
  return `Something went wrong (HTTP ${status}). Try again.`;
}

/** Absolute URL for a plain link to an API path (for downloads such as the CSV export). */
export const apiHref = (path) => new URL(`${API_URL}${path}`, window.location.origin).toString();

export const apiGet = (path, query) => request(path, { query });
export const apiPost = (path, body, query) => request(path, { method: 'POST', body, query });
export const apiPut = (path, body) => request(path, { method: 'PUT', body });
