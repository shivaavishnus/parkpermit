// Module: occupancy and capacity (E4-S2). Core recount from skill Step 2: every bar must equal an independent recount.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';
import { fixtureLots, SHIFT_WINDOWS } from '../support/fixture.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

const LOTS = ['LOT-A', 'LOT-B', 'LOT-C', 'LOT-D', 'LOT-E'];
const SHIFTS = ['early', 'afternoon', 'night'];

async function allocation(request) {
  await loginApi(request);
  const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  return body;
}

// Recount general-bay load per lot, vehicle and window from the placements. Suggested rows count (engine rule).
function recount(placements) {
  const out = {};
  for (const lot of LOTS) {
    out[lot] = { car: { early: 0, afternoon: 0, night: 0 }, bike: { early: 0, afternoon: 0, night: 0 } };
  }
  for (const p of placements) {
    if (!p.lotId || !['placed', 'suggested'].includes(p.status)) continue;
    if (p.bayType !== 'general') continue;
    for (const w of SHIFT_WINDOWS[p.shift] ?? []) out[p.lotId][p.vehicle][w] += 1;
  }
  return out;
}

// Numbers shown on a lot page, in order: car early/afternoon/night, then bike early/afternoon/night.
// Only the text above the approval panel is read, so accessible-bay counts ("2 / 2 used") are excluded.
function barsOnLotPage(text) {
  const section = text.split('Approval')[0];
  return [...section.matchAll(/(\d+) \/ (\d+)/g)].map((m) => Number(m[1]));
}

test.describe('independent recount (skill Step 2)', () => {
  test('recounted loads match the allocation API for every lot, vehicle and window', async ({ request }) => {
    const a = await allocation(request);
    const counts = recount(a.placements);
    for (const lot of LOTS) {
      for (const vehicle of ['car', 'bike']) {
        for (const w of SHIFTS) {
          expect(counts[lot][vehicle][w], `${lot} ${vehicle} ${w}`).toBe(a.lots[lot][vehicle].load[w]);
        }
      }
    }
  });

  test('general capacity from the API equals total - accessible - visitor - reserved in the fixture', async ({ request }) => {
    const a = await allocation(request);
    const caps = fixtureLots();
    for (const lot of LOTS) {
      expect(a.lots[lot].car.generalCap, `${lot} car`).toBe(caps[lot].car);
      expect(a.lots[lot].bike.generalCap, `${lot} bike`).toBe(caps[lot].bike);
    }
  });

  test('car and bike permit totals equal the applicants assigned to each lot', async ({ request }) => {
    const a = await allocation(request);
    for (const lot of LOTS) {
      const assigned = a.placements.filter((p) => p.lotId === lot).length;
      expect(a.lots[lot].car.permits + a.lots[lot].bike.permits, lot).toBe(assigned);
    }
  });
});

test.describe('lot page matches the API', () => {
  for (const lot of LOTS) {
    test(`${lot} bars equal the API loads`, async ({ page, request }) => {
      await loginUi(page);
      const a = await allocation(request);
      await page.goto(`/terms/${TERM_ID}/lots/${lot}`, { waitUntil: 'networkidle' });
      const shown = barsOnLotPage(await page.innerText('body'));
      const expected = [...SHIFTS.map((w) => a.lots[lot].car.load[w]), ...SHIFTS.map((w) => a.lots[lot].bike.load[w])];
      expect(shown).toEqual(expected);
    });
  }

  // Known defect (report item 1): the summary counts accessible-bay holders as general-bay permits.
  test('summary sentence counts only general-bay permits', async ({ page, request }) => {
    test.fail(true, 'Known defect: sentence counts accessible-bay permits (report item 1).');
    await loginUi(page);
    const a = await allocation(request);
    for (const lot of LOTS) {
      await page.goto(`/terms/${TERM_ID}/lots/${lot}`, { waitUntil: 'networkidle' });
      const m = (await page.innerText('body')).match(/(\d+) permits share (\d+) general bays/);
      if (!m) continue;
      expect(Number(m[1]), `${lot} general-bay permits`).toBe(a.lots[lot].car.permits - a.lots[lot].car.accessibleUsed);
    }
  });

  // Known defect (report item 2): page 2 count says "Showing 4 of 29" instead of "26–29 of 29".
  test('last page of the applicant table reports its real range', async ({ page }) => {
    test.fail(true, 'Known defect: paging summary on page 2 (report item 2).');
    await loginUi(page);
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    const next = page.getByRole('button', { name: /^next/i });
    test.skip((await next.count()) === 0, 'Library Lot fits on one page.');
    await next.first().click();
    await expect(page.getByText(/Showing 26[–-]29 of 29/)).toBeVisible();
  });
});
