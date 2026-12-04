// Module: privacy and shareable reasons (E3-S5, E4-S4, E7-S2). P0. Checks API responses and pages for personal data.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';
import { fixtureApplicants, fixtureLots } from '../support/fixture.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

const FORBIDDEN_KEYS = ['name', 'gender', 'age', 'dob', 'medical', 'diagnosis', 'email', 'phone', 'address'];
const MEDICAL_WORDS = /medical|diagnos|wheelchair|pregnan|illness|injur|disabilit/i;

function keysDeep(value, out = new Set()) {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, out));
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysDeep(v, out);
    }
  }
  return out;
}

async function fetchAll(request) {
  await loginApi(request);
  const alloc = await getJson(request, `/terms/${TERM_ID}/allocation`);
  const decisions = await getJson(request, `/terms/${TERM_ID}/decisions`);
  const lots = await Promise.all(
    Object.keys(fixtureLots()).map((id) => getJson(request, `/terms/${TERM_ID}/lots/${id}`)),
  );
  return { alloc: alloc.body, decisions: decisions.body, lots: lots.map((l) => l.body) };
}

test.describe('API responses carry no personal fields', () => {
  test('applicant records (placements and decisions) have no name, gender, age or medical fields', async ({ request }) => {
    const { alloc, decisions } = await fetchAll(request);
    for (const rec of [...alloc.placements, ...decisions.items]) {
      for (const key of FORBIDDEN_KEYS) expect(Object.keys(rec), `${rec.appId} has "${key}"`).not.toContain(key);
    }
  });

  test('no applicant name from the fixture appears in any API response', async ({ request }) => {
    const names = fixtureApplicants().map((x) => x.name);
    const { alloc, decisions, lots } = await fetchAll(request);
    const bodies = JSON.stringify({ alloc, decisions, lots });
    for (const name of names) expect(bodies.includes(name), 'a fixture name leaked into an API response').toBe(false);
  });

  test('no medical wording appears anywhere in the API responses', async ({ request }) => {
    const { alloc, decisions, lots } = await fetchAll(request);
    expect(MEDICAL_WORDS.test(JSON.stringify({ alloc, decisions, lots }))).toBe(false);
  });

  test('applicant objects expose no unexpected top-level fields', async ({ request }) => {
    const { alloc } = await fetchAll(request);
    const allowed = new Set([
      'appId', 'lotId', 'bayType', 'status', 'choiceRank', 'flags', 'reason', 'unmet', 'resolved', 'byAdmin',
      'decision', 'type', 'shift', 'vehicle', 'homeBlock', 'arrivalTime', 'departureTime', 'prefs', 'accessibility',
    ]);
    for (const p of alloc.placements) {
      for (const k of Object.keys(p)) expect(allowed.has(k), `${p.appId} exposes "${k}"`).toBe(true);
    }
  });
});

test.describe('reasons are shareable (CLAUDE.md rule 6)', () => {
  test('a reason mentions only its own applicant (no other applicant id)', async ({ request }) => {
    const { alloc } = await fetchAll(request);
    for (const p of alloc.placements) {
      const others = (p.reason.match(/APP-\d{4}/g) ?? []).filter((id) => id !== p.appId);
      expect(others, `${p.appId} reason names another applicant`).toEqual([]);
    }
  });

  test('a reason never contains an applicant name or medical wording', async ({ request }) => {
    const { alloc } = await fetchAll(request);
    const names = fixtureApplicants().map((x) => x.name);
    for (const p of alloc.placements) {
      for (const name of names) expect(p.reason.includes(name), p.appId).toBe(false);
      expect(MEDICAL_WORDS.test(p.reason), p.appId).toBe(false);
    }
  });
});

test.describe('pages show no applicant names', () => {
  test('dashboard and lot pages show no applicant name', async ({ page }) => {
    await loginUi(page);
    const names = fixtureApplicants().map((x) => x.name);
    const urls = [`/terms/${TERM_ID}`, ...Object.keys(fixtureLots()).map((id) => `/terms/${TERM_ID}/lots/${id}`)];
    for (const url of urls) {
      await page.goto(url, { waitUntil: 'networkidle' });
      const text = await page.innerText('body');
      for (const name of names) expect(text.includes(name), `${url} shows a name`).toBe(false);
    }
  });

  test.fixme('exports contain only the approved columns (E7-S2 export not built yet)', async () => {});
});
