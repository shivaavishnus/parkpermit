// Module: accessible bays (E3-S2, E4-S3, E6-S2). P0: these rules are never relaxed, and there is no override.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';
import { fixtureApplicants } from '../support/fixture.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

async function allocation(request) {
  await loginApi(request);
  const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  return body;
}

test.describe('accessible bays are for holders only (P0)', () => {
  test('every placed holder is in an accessible bay', async ({ request }) => {
    const a = await allocation(request);
    const holders = new Set(fixtureApplicants().filter((x) => x.accessibility && x.active).map((x) => x.id));
    for (const p of a.placements) {
      if (holders.has(p.appId) && p.status === 'placed') {
        expect(p.bayType, `${p.appId} holder`).toBe('accessible');
      }
    }
  });

  test('no non-holder is ever in an accessible bay', async ({ request }) => {
    const a = await allocation(request);
    const holders = new Set(fixtureApplicants().filter((x) => x.accessibility).map((x) => x.id));
    for (const p of a.placements) {
      if (p.bayType === 'accessible') expect(holders.has(p.appId), `${p.appId} is not a holder`).toBe(true);
    }
  });

  test('accessible bays per lot and vehicle are never oversold (one holder per bay)', async ({ request }) => {
    const a = await allocation(request);
    for (const [lotId, lot] of Object.entries(a.lots)) {
      for (const vehicle of ['car', 'bike']) {
        const used = a.placements.filter(
          (p) => p.lotId === lotId && p.vehicle === vehicle && p.bayType === 'accessible' && p.status === 'placed',
        ).length;
        expect(used, `${lotId} ${vehicle} accessible`).toBeLessThanOrEqual(lot[vehicle].accessibleCap);
        expect(lot[vehicle].accessibleUsed, `${lotId} ${vehicle} used count`).toBe(used);
      }
    }
  });

  test('summary confirms every holder is accounted for in an accessible bay', async ({ request }) => {
    const a = await allocation(request);
    const holders = fixtureApplicants().filter((x) => x.accessibility && x.active).length;
    expect(a.summary.accessibility.holders).toBe(holders);
    expect(a.summary.accessibility.ok).toBe(true);
    expect(a.summary.accessibility.inAccessibleBay).toBe(holders);
  });
});

test.describe('accessible bay panel on the lot page', () => {
  test('panel shows the API usage for each lot', async ({ page, request }) => {
    await loginUi(page);
    const a = await allocation(request);
    for (const lotId of Object.keys(a.lots)) {
      await page.goto(`/terms/${TERM_ID}/lots/${lotId}`, { waitUntil: 'networkidle' });
      const text = await page.innerText('body');
      const car = a.lots[lotId].car;
      expect(text, lotId).toContain(`Car accessible bays: ${car.accessibleUsed} / ${car.accessibleCap} used.`);
    }
  });
});
