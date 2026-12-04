// UI flows that create and change a term. Only used by write tests (PP_WRITE=1).
import { expect } from '@playwright/test';
import path from 'node:path';
import { API_URL, FIXTURE_DIR } from './env.js';

export const APPLICATIONS_CSV = path.join(FIXTURE_DIR, 'applications.csv');
export const LOTS_CSV = path.join(FIXTURE_DIR, 'lots.csv');

export async function createTermUi(page, name) {
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.getByLabel('Term name').fill(name);
  await page.getByRole('button', { name: 'Create term' }).click();
  await page.waitForURL(/\/terms\/[^/]+\/upload/, { timeout: 60_000 });
  return page.url().match(/\/terms\/([^/]+)\//)[1];
}

// Uploads the synthetic UAT fixture. On a term that already has data, confirms the replace.
export async function uploadFixtureUi(page, termId) {
  await page.goto(`/terms/${termId}/upload`, { waitUntil: 'networkidle' });
  await page.waitForSelector('input[type=file]', { state: 'attached', timeout: 30_000 });
  const inputs = await page.$$('input[type=file]');
  await inputs[0].setInputFiles(APPLICATIONS_CSV);
  await inputs[1].setInputFiles(LOTS_CSV);
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  const replace = page.getByRole('button', { name: 'Replace and clear proposal' });
  if (await replace.count()) await replace.click();
  await expect(page.getByRole('button', { name: 'Run allocation' })).toBeVisible({ timeout: 60_000 });
}

export async function runAllocationUi(page, termId) {
  await uploadFixtureUi(page, termId);
  await page.getByRole('button', { name: 'Run allocation' }).click();
  await expect
    .poll(async () => (await page.request.get(`${API_URL}/terms/${termId}/allocation`)).status(), { timeout: 120_000 })
    .toBe(200);
}

// Move one placed applicant to another lot and undo it. Returns the before/after lot ids.
export async function moveAndUndoUi(page, termId, appId, targetLabel) {
  await page.goto(`/terms/${termId}/lots/LOT-A`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: `Move ${appId}` }).click();
  const dlg = page.getByRole('dialog').first();
  await dlg.getByLabel('Target lot').selectOption({ label: targetLabel });
  await dlg.getByLabel('Note').fill(`E2E move and undo for ${appId}`);
  await dlg.getByRole('button', { name: 'Confirm move' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0, { timeout: 30_000 });
  await page.goto(`/terms/${termId}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Undo last move/ }).click();
  await page.waitForTimeout(1500);
}
