// Module: allocation dashboard (E4-S1). Every number on the overview must match the allocation API.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

const LETTER_TO_LOT = { A: 'LOT-A', B: 'LOT-B', C: 'LOT-C', D: 'LOT-D', E: 'LOT-E' };

async function overviewWithApi(page, request) {
  await loginUi(page);
  await loginApi(request);
  const { body: a } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  await page.goto(`/terms/${TERM_ID}`, { waitUntil: 'networkidle' });
  await expect(page.getByText('Proposed allocation')).toBeVisible();
  return { a, text: await page.innerText('body') };
}

test.describe('summary numbers', () => {
  test('open decisions, chosen-lot share and first-choice share match the API', async ({ page, request }) => {
    const { a, text } = await overviewWithApi(page, request);
    const s = a.summary;
    expect(text).toMatch(new RegExp(`Open decisions\\s+${s.openDecisions}\\b`));
    const firstChoicePct = Math.round((s.byChoiceRank[1] / s.considered) * 100);
    expect(text).toMatch(new RegExp(`${firstChoicePct}%\\s+1st choice`));
    expect(text).toMatch(new RegExp(`Placed in a chosen lot\\s+${Math.round(s.inChoicePct * 100)}%`));
  });

  test('accessible bays summary matches the API', async ({ page, request }) => {
    const { a, text } = await overviewWithApi(page, request);
    const acc = a.summary.accessibility;
    expect(text).toMatch(new RegExp(`Accessible bays\\s+${acc.inAccessibleBay} / ${acc.holders}`));
    expect(text).toContain('All holders placed');
  });

  test('"near capacity" cards equal the lots flagged at risk', async ({ page, request }) => {
    const { a, text } = await overviewWithApi(page, request);
    const cards = text.split('Peak occupancy per shift against general capacity')[1];
    const nearCount = (cards.match(/Near capacity/g) ?? []).length;
    expect(nearCount).toBe(a.summary.lotsAtRisk.length);
  });
});

test.describe('lot cards', () => {
  test('each lot card shows the API loads, with percentages rounded from the caps', async ({ page, request }) => {
    const { a, text } = await overviewWithApi(page, request);
    const section = text.split('Peak occupancy per shift against general capacity')[1];
    const blocks = section.split(/\n(?=[A-E]\n)/).filter((b) => /^[A-E]\n/.test(b));
    expect(blocks).toHaveLength(5);
    for (const block of blocks) {
      const lotId = LETTER_TO_LOT[block[0]];
      const lot = a.lots[lotId];
      const bars = [...block.matchAll(/(\d+) \/ (\d+)\s+(\d+)%/g)];
      expect(bars.length, `${lotId} bars`).toBe(6);
      const expectedLoads = [
        ...['early', 'afternoon', 'night'].map((w) => lot.car.load[w]),
        ...['early', 'afternoon', 'night'].map((w) => lot.bike.load[w]),
      ];
      const expectedCaps = [lot.car.generalCap, lot.car.generalCap, lot.car.generalCap, lot.bike.generalCap, lot.bike.generalCap, lot.bike.generalCap];
      bars.forEach((m, i) => {
        expect(Number(m[1]), `${lotId} bar ${i} load`).toBe(expectedLoads[i]);
        expect(Number(m[2]), `${lotId} bar ${i} cap`).toBe(expectedCaps[i]);
        expect(Number(m[3]), `${lotId} bar ${i} percent`).toBe(Math.round((expectedLoads[i] / expectedCaps[i]) * 100));
      });
    }
  });
});
