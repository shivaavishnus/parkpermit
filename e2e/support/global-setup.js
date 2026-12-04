// Runs once before the suite. With PP_WRITE=1 and no PP_TERM_ID, it creates a fresh term, uploads the
// synthetic UAT fixture and runs the allocation, then stores the term id for the read and write specs.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { ADMIN, BASE_URL, STATE_FILE, WRITE, hasCredentials } from './env.js';
import { loginUi } from './session.js';
import { createTermUi, runAllocationUi } from './term.js';

export default async function globalSetup() {
  fs.rmSync(STATE_FILE, { force: true }); // never reuse a term id from an earlier run
  if (!hasCredentials) {
    console.warn('[e2e] No admin credentials. Set PP_EMAIL and PP_PASSWORD, or fill test-data.local.json.');
    return;
  }
  if (!WRITE) {
    if (!process.env.PP_TERM_ID) console.warn('[e2e] Read tests need PP_TERM_ID, or PP_WRITE=1 to create a term.');
    return;
  }
  if (process.env.PP_TERM_ID) return;

  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: BASE_URL });
  try {
    await loginUi(page);
    const name = `E2E run ${new Date().toISOString().slice(0, 16)}`;
    const termId = await createTermUi(page, name);
    await runAllocationUi(page, termId);
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify({ termId, name, createdBy: ADMIN.email.replace(/^(.).*@/, '$1***@') }, null, 2));
    console.log(`[e2e] created term "${name}" (${termId})`);
  } finally {
    await browser.close();
  }
}
