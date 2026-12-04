// Module: audit log (E7-S3). Every change writes an event with the before and after values.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginUi, loginApi, getJson } from '../support/session.js';
import { moveAndUndoUi } from '../support/term.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

test.describe('audit log', () => {
  test('@write a move and its undo are listed newest first, with the note and the lot change', async ({ page, request }) => {
    await loginUi(page);
    await loginApi(request);
    const { body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
    const p = body.placements.find((x) => x.lotId === 'LOT-A' && x.status === 'placed' && x.bayType === 'general' && !x.accessibility);
    expect(p).toBeTruthy();

    await moveAndUndoUi(page, TERM_ID, p.appId, 'Sports Lot — 880 m');
    await page.goto(`/terms/${TERM_ID}/audit`, { waitUntil: 'networkidle' });
    const text = await page.innerText('body');

    const undoAt = text.indexOf('Move undone');
    const moveAt = text.indexOf('Applicant moved');
    expect(undoAt, 'undo event missing').toBeGreaterThan(-1);
    expect(moveAt, 'move event missing').toBeGreaterThan(-1);
    expect(undoAt, 'undo should be newer, so listed first').toBeLessThan(moveAt);
    expect(text).toContain(`E2E move and undo for ${p.appId}`);
    expect(text).toContain(`LOT-A · placed → LOT-D · placed`);
  });

  // Known gap (report item 5): uploads and allocation runs are not in the audit log yet.
  test('audit log records uploads and allocation runs', async ({ page }) => {
    test.fail(true, 'Known gap: uploads and runs are not recorded (report item 5); confirm against E7-S3 scope.');
    await loginUi(page);
    await page.goto(`/terms/${TERM_ID}/audit`, { waitUntil: 'networkidle' });
    const text = (await page.innerText('body')).toLowerCase();
    expect(text).toMatch(/upload/);
    expect(text).toMatch(/allocation run|run/);
  });
});
