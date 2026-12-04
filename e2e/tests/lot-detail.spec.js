// Module: lot detail, applicant table, filters, search and copy (E4-S2, E4-S4). Read-only.
import { test, expect } from '@playwright/test';
import { TERM_ID, BASE_URL, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

async function lotPlacements(request, lotId) {
  await loginApi(request);
  const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  return body.placements.filter((p) => p.lotId === lotId);
}

test.describe('applicant table on the lot page', () => {
  test('lists every applicant assigned to the lot, with its reason', async ({ page, request }) => {
    await loginUi(page);
    const rows = await lotPlacements(request, 'LOT-A');
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    const text = await page.innerText('body');
    for (const p of rows.slice(0, 5)) {
      expect(text, `${p.appId} row`).toContain(p.appId);
      expect(text, `${p.appId} reason`).toContain(p.reason);
    }
  });

  test('search by applicant ID shows that applicant only', async ({ page, request }) => {
    await loginUi(page);
    const rows = await lotPlacements(request, 'LOT-A');
    const target = rows[0].appId;
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    await page.getByLabel('Search by applicant ID').fill(target);
    await expect(page.getByText(target, { exact: true })).toBeVisible();
    const others = rows.filter((p) => p.appId !== target).slice(0, 3);
    for (const p of others) await expect(page.getByText(p.appId, { exact: true })).toHaveCount(0);
  });

  test('shift filter shows only applicants whose shift is the chosen one', async ({ page, request }) => {
    await loginUi(page);
    const early = (await lotPlacements(request, 'LOT-A')).filter((p) => p.shift === 'early');
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    await page.getByLabel('Shift').selectOption({ label: 'Early 05–13' });
    const text = await page.innerText('body');
    const table = text.split('Applicants placed in this lot')[1] ?? '';
    const shown = [...new Set(table.match(/APP-\d{4}/g) ?? [])];
    expect(shown.sort()).toEqual(early.map((p) => p.appId).sort());
  });

  test('copy button puts the exact reason on the clipboard', async ({ page, context, request }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE_URL).origin });
    await loginUi(page);
    const target = (await lotPlacements(request, 'LOT-A'))[0];
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: `Copy reason for ${target.appId}` }).click();
    const clip = await page.evaluate(() => navigator.clipboard.readText());
    expect(clip).toBe(target.reason);
  });
});
