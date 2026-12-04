// Single place for environment settings. Nothing secret is hard-coded here.
//
// Precedence for credentials and URLs: process.env (PP_*) > ../test-data.local.json (git-ignored).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, '..', '..');
export const FIXTURE_DIR = path.join(REPO_ROOT, 'data', 'fixtures', 'uat');

function readLocalConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'test-data.local.json'), 'utf8'));
  } catch {
    return {};
  }
}
const local = readLocalConfig();

export const BASE_URL = process.env.PP_BASE_URL ?? local.baseUrl ?? 'http://localhost:5173';

// Local dev talks to the API on :4000 (see client/src/api/client.js); deployed builds are same-origin.
export const API_URL =
  process.env.PP_API_URL ??
  (BASE_URL.includes('localhost') ? 'http://localhost:4000/api' : `${BASE_URL}/api`);

export const ADMIN = {
  email: process.env.PP_EMAIL ?? local.admin?.email ?? '',
  password: process.env.PP_PASSWORD ?? local.admin?.password ?? '',
};

// Written by global setup (support/global-setup.js) when it creates a term. Git-ignored.
export const STATE_FILE = path.join(here, '..', '.state', 'run.json');

function termFromState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')).termId ?? '';
  } catch {
    return '';
  }
}

// A term with a completed allocation. Use PP_TERM_ID, or the term global setup created in this run.
export const TERM_ID = process.env.PP_TERM_ID ?? termFromState();

// Write tests change data (create term, upload, move, undo). They run only with PP_WRITE=1.
export const WRITE = process.env.PP_WRITE === '1';

export const hasCredentials = Boolean(ADMIN.email && ADMIN.password);
