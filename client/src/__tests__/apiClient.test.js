import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiGet, apiPost, ApiRequestError, fallbackMessage } from '../api/client.js';

function stubOnce(response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      if (response instanceof Error) throw response;
      return {
        ok: response.status < 400,
        status: response.status,
        text: async () => response.body ?? '',
      };
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('API client errors', () => {
  it('keeps the API error shape when the server answers with JSON', async () => {
    stubOnce({
      status: 401,
      body: JSON.stringify({
        error: { code: 'UNAUTHORIZED', message: 'Invalid email or password.' },
      }),
    });
    await expect(apiPost('/auth/login', {})).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid email or password.',
    });
  });

  it('explains an empty 403 as a network access rule (e.g. an IP allowlist in front of the API)', async () => {
    stubOnce({ status: 403, body: '' });
    const err = await apiPost('/auth/login', {}).catch((e) => e);
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.code).toBe('BLOCKED');
    expect(err.message).toMatch(/can't be reached from this network/);
  });

  it('does not crash on a non-JSON error page and reports the status', async () => {
    stubOnce({ status: 502, body: '<html><body>Bad gateway</body></html>' });
    await expect(apiGet('/terms/x')).rejects.toMatchObject({
      status: 502,
      message: 'The server had a problem (HTTP 502). Try again in a moment.',
    });
  });

  it('turns a dropped connection into a readable error', async () => {
    stubOnce(new TypeError('Failed to fetch'));
    await expect(apiGet('/auth/me')).rejects.toMatchObject({ status: 0, code: 'NETWORK' });
  });

  it('falls back to the status for other unreadable errors', () => {
    expect(fallbackMessage(404, false)).toBe('Something went wrong (HTTP 404). Try again.');
  });
});
