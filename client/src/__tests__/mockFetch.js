import { vi } from 'vitest';

/**
 * Installs a `fetch` stub for one test. `routes` is `[{ method, path, responses }]`; a request
 * matches the first route whose `path` is a substring of the URL and whose method matches
 * (default GET). Each match advances that route's own cursor through `responses` and then
 * repeats the last one, so a route can simulate "blocked once, then succeeds" with two entries.
 */
export function stubFetch(routes) {
  const cursors = new Map();
  const fetchMock = vi.fn(async (url, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const href = typeof url === 'string' ? url : url.toString();
    const route = routes.find((r) => href.includes(r.path) && (r.method ?? 'GET') === method);
    if (!route) throw new Error(`stubFetch: no handler for ${method} ${href}`);

    const index = cursors.get(route) ?? 0;
    const response = route.responses[Math.min(index, route.responses.length - 1)];
    cursors.set(route, index + 1);

    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      text: async () => (response.body === undefined ? '' : JSON.stringify(response.body)),
    };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
