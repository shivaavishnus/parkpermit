// Module: keyboard and screen-reader basics (WCAG 2.1 AA, test plan section 3 and PRD section 9).
// Covers the sign-in form, the dashboard controls and the Move dialog. Colour-only checks are in dashboard.spec.js.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
});

test.describe('sign-in form (keyboard)', () => {
  test('Tab moves through Email, Password and Sign in in that order', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.getByLabel('Email').focus();
    await page.keyboard.press('Tab');
    await expect(page.getByLabel('Password')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeFocused();
  });
});

test.describe('dashboard controls', () => {
  test.beforeAll(() => {
    test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
  });

  test('every button on the overview has an accessible name', async ({ page }) => {
    await loginUi(page);
    await page.goto(`/terms/${TERM_ID}`, { waitUntil: 'networkidle' });
    const buttons = page.getByRole('button');
    const count = await buttons.count();
    for (let i = 0; i < count; i++) {
      const b = buttons.nth(i);
      const name = (await b.getAttribute('aria-label')) || (await b.innerText()).trim();
      expect(name.length, `button ${i} has no accessible name`).toBeGreaterThan(0);
    }
  });

  test('Move dialog is labelled, modal, and returns focus to its button on close', async ({ page, request }) => {
    await loginUi(page);
    await loginApi(request);
    const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
    const appId = body.placements.find((p) => p.lotId === 'LOT-A' && p.status === 'placed').appId;

    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    const trigger = page.getByRole('button', { name: `Move ${appId}` });
    await trigger.click();
    const dlg = page.getByRole('dialog').first();
    await expect(dlg).toHaveAttribute('aria-modal', 'true');
    await expect(dlg).toHaveAccessibleName(/Move/);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });

  // Known gap (MoveDialog checkpoint 6): focus is trapped only at the start and end, not on every Tab.
  test('Tab cannot leave the Move dialog while it is open', async ({ page, request }) => {
    test.fail(true, 'Known gap: no full focus trap in MoveDialog (checkpoint 6 notes).');
    await loginUi(page);
    await loginApi(request);
    const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
    const appId = body.placements.find((p) => p.lotId === 'LOT-A' && p.status === 'placed').appId;
    await page.goto(`/terms/${TERM_ID}/lots/LOT-A`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: `Move ${appId}` }).click();
    for (let i = 0; i < 40; i++) await page.keyboard.press('Tab');
    const insideDialog = await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'));
    expect(insideDialog).toBe(true);
    await page.keyboard.press('Escape');
  });
});
