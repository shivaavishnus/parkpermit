// Module: Move (E6-S1 preview, E6-S2 validate and save, E6-S3 undo). Preview and block tests are read-only;
// the commit test changes the term and is tagged @write.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

const TARGET_LABEL = 'Sports Lot — 880 m';

// A general-bay car applicant placed in Library Lot on the early shift. Moving them changes only the early window.
async function pickMovable(request) {
  await loginApi(request);
  const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  const p = body.placements.find(
    (x) => x.lotId === 'LOT-A' && x.status === 'placed' && x.bayType === 'general' && x.vehicle === 'car' && x.shift === 'early' && !x.accessibility,
  );
  expect(p, 'need a general early car applicant in LOT-A').toBeTruthy();
  return { appId: p.appId, version: body.version, lots: body.lots };
}

async function openMove(page, appId) {
  await loginUi(page);
  await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Move ${appId}` }).click();
  const dlg = page.getByRole('dialog').first();
  await expect(dlg).toBeVisible();
  return dlg;
}

test.describe('preview (E6-S1)', () => {
  test('preview shows before and after load for both lots and saves nothing', async ({ page, request }) => {
    const { appId, version, lots } = await pickMovable(request);
    const dlg = await openMove(page, appId);
    await dlg.getByLabel('Target lot').selectOption({ label: TARGET_LABEL });
    await expect(dlg.getByText(/From · Library Lot/)).toBeVisible();

    const fromBefore = lots['LOT-A'].car.load.early;
    const toBefore = lots['LOT-D'].car.load.early;
    const text = await dlg.innerText();
    const step = (from, to) => new RegExp(`Early 05–13\\s+${from}\\s+→\\s+${to}\\s+/\\s+13`);
    expect(text).toMatch(step(fromBefore, fromBefore - 1));
    expect(text).toMatch(step(toBefore, toBefore + 1));

    await dlg.getByRole('button', { name: 'Cancel' }).click();
    const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
    expect(body.version, 'preview must not change the allocation').toBe(version);
  });

  test('preview warns that a non-choice lot is not one of the applicant’s choices', async ({ page, request }) => {
    const { appId } = await pickMovable(request);
    const dlg = await openMove(page, appId);
    await dlg.getByLabel('Target lot').selectOption({ label: TARGET_LABEL });
    await expect(dlg.getByText("Sports Lot is not one of this applicant's choices.")).toBeVisible();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
  });
});

test.describe('validate before save (E6-S2)', () => {
  test('a non-holder cannot be moved into an accessible bay: confirm is disabled', async ({ page, request }) => {
    const { appId } = await pickMovable(request);
    const dlg = await openMove(page, appId);
    await dlg.getByLabel('Target lot').selectOption({ label: TARGET_LABEL });
    await dlg.getByLabel('Bay type').selectOption({ label: 'Accessible bay' });
    await expect(dlg.getByText('Accessible bays are only for accessibility permit holders.')).toBeVisible();
    await expect(dlg.getByRole('button', { name: 'Confirm move' })).toBeDisabled();
    await dlg.getByRole('button', { name: 'Cancel' }).click();
  });

  test('dialog is modal and Escape closes it without a change', async ({ page, request }) => {
    const { appId, version } = await pickMovable(request);
    const dlg = await openMove(page, appId);
    await expect(dlg).toHaveAttribute('aria-modal', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
    expect(body.version).toBe(version);
  });
});

test.describe('commit and undo (E6-S2, E6-S3)', () => {
  test('@write a general move saves, updates both lots, and undo restores the placement', async ({ page, request }) => {
    const { appId } = await pickMovable(request);
    const dlg = await openMove(page, appId);
    await dlg.getByLabel('Target lot').selectOption({ label: TARGET_LABEL });
    await dlg.getByLabel('Note').fill(`E2E commit and undo for ${appId}`);
    await dlg.getByRole('button', { name: 'Confirm move' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });

    const moved = await getJson(request, `/terms/${TERM_ID}/allocation`);
    expect(moved.body.placements.find((p) => p.appId === appId).lotId).toBe('LOT-D');

    await page.goto(`/terms/${TERM_ID}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Undo last move/ }).click();
    await expect
      .poll(async () => (await getJson(request, `/terms/${TERM_ID}/allocation`)).body.placements.find((p) => p.appId === appId).lotId)
      .toBe('LOT-A');
  });
});
