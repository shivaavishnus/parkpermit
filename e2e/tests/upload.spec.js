// Module: term setup and upload (E2-S1, E2-S2, E2-S3). Test plan: P1 upload, P0 normalisation.
import { test, expect } from '@playwright/test';
import { ADMIN, TERM_ID, hasCredentials } from '../support/env.js';
import { loginApi, loginUi, getJson } from '../support/session.js';
import { fixtureApplicants, fixtureLots } from '../support/fixture.js';
import { APPLICATIONS_CSV, LOTS_CSV } from '../support/term.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

test.describe('upload summary and known data issues', () => {
  test('summary matches the fixture: applicants and lots counted, no rows lost', async ({ request }) => {
    await loginApi(request);
    const { body } = await getJson(request, `/terms/${TERM_ID}`);
    expect(body.uploadSummary.applicants).toBe(fixtureApplicants().length);
    expect(body.uploadSummary.rowsRead).toBe(fixtureApplicants().length);
    expect(body.uploadSummary.lots).toBe(Object.keys(fixtureLots()).length);
  });

  test('known data issues are counted, not silently fixed (E2-S3)', async ({ request }) => {
    await loginApi(request);
    const { body } = await getJson(request, `/terms/${TERM_ID}`);
    const apps = fixtureApplicants();
    const issues = body.uploadSummary.issues;
    expect(issues.hoursVaries).toBe(apps.filter((a) => a.shift === 'varies').length);
    expect(issues.noLongerOnCampus).toBe(apps.filter((a) => !a.active).length);
    expect(issues.sameLotAllChoices).toBeGreaterThan(0);
    expect(issues.pastOccupancyContextOnly).toBe(true);
  });
});

test.describe('upload screen', () => {
  test('upload is blocked until both files are chosen', async ({ page }) => {
    await loginUi(page);
    await page.goto(`/terms/${TERM_ID}/upload`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Choose both files to continue.')).toBeVisible();
  });

  // Replacing data must ask first; Cancel must keep the previous data and proposal.
  test('@write re-upload asks for confirmation and Cancel keeps the proposal', async ({ page, request }) => {
    await loginUi(page);
    await loginApi(request);
    const before = await getJson(request, `/terms/${TERM_ID}/allocation`);
    expect(before.status).toBe(200);

    await page.goto(`/terms/${TERM_ID}/upload`, { waitUntil: 'networkidle' });
    await page.waitForSelector('input[type=file]', { state: 'attached' });
    const inputs = await page.$$('input[type=file]');
    await inputs[0].setInputFiles(APPLICATIONS_CSV);
    await inputs[1].setInputFiles(LOTS_CSV);
    await page.getByRole('button', { name: 'Upload', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Replace and clear proposal' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).first().click();

    const after = await getJson(request, `/terms/${TERM_ID}/allocation`);
    expect(after.status).toBe(200);
    expect(after.body.version).toBe(before.body.version);
  });

  test.fixme('CSV over 2 MB is rejected (needs a generated 2 MB fixture)', async () => {});
  test.fixme('wrong file type is rejected with a clear message (needs a non-CSV fixture)', async () => {});
});
