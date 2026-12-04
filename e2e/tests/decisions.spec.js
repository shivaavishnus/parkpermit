// Module: decisions list (E5-S1, E5-S2). Read-only checks here; resolve actions are placeholders below.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

const DECISION_FLAGS = ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'];

async function decisions(request) {
  await loginApi(request);
  const { body: alloc } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  const { body } = await getJson(request, `/terms/${TERM_ID}/decisions`);
  return { alloc, items: body.items, count: body.count };
}

test.describe('decision list (E5-S1)', () => {
  test('open decisions count equals the dashboard summary', async ({ request }) => {
    const { alloc, items, count } = await decisions(request);
    expect(count).toBe(alloc.summary.openDecisions);
    expect(items).toHaveLength(count);
  });

  test('every decision has a reason and a decision flag', async ({ request }) => {
    const { items } = await decisions(request);
    for (const d of items) {
      expect(d.reason, d.appId).toBeTruthy();
      const flagged = d.flags.some((f) => DECISION_FLAGS.includes(f)) || d.unmet.length > 0;
      expect(flagged, `${d.appId} is listed without a decision reason`).toBe(true);
    }
  });

  test('accessibility items sort before other decisions', async ({ request }) => {
    const { items } = await decisions(request);
    const firstPlain = items.findIndex((d) => d.unmet.length === 0);
    if (firstPlain === -1) return;
    const laterUnmet = items.slice(firstPlain).filter((d) => d.unmet.length > 0);
    expect(laterUnmet.map((d) => d.appId)).toEqual([]);
  });

  test('decision page lists every open applicant', async ({ page, request }) => {
    await loginUi(page);
    const { items } = await decisions(request);
    await page.goto(`/terms/${TERM_ID}/decisions`, { waitUntil: 'networkidle' });
    const text = await page.innerText('body');
    for (const d of items) expect(text, `${d.appId} missing from decisions page`).toContain(d.appId);
  });
});

test.describe('decision actions (E5-S2) — to automate', () => {
  test.fixme('accept a suggestion with a note: row leaves the list and an audit event is written', async () => {});
  test.fixme('waitlist, confirm exclusion and reinstate each require a note', async () => {});
  test.fixme('a resolve with no note is rejected with VALIDATION', async () => {});
});
