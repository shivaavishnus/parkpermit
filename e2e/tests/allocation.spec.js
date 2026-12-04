// Module: allocation engine output (E3-S1..S5). Read-only; checks the API response against the rules in CLAUDE.md.
import { test, expect } from '@playwright/test';
import { TERM_ID, hasCredentials } from '../support/env.js';
import { loginApi, getJson } from '../support/session.js';
import { fixtureApplicants } from '../support/fixture.js';

test.beforeAll(() => {
  test.skip(!hasCredentials, 'No admin credentials.');
  test.skip(!TERM_ID, 'No term: set PP_TERM_ID or run with PP_WRITE=1.');
});

async function allocation(request) {
  await loginApi(request);
  const { status, body } = await getJson(request, `/terms/${TERM_ID}/allocation`);
  expect(status, 'allocation must exist; run the allocation first').toBe(200);
  return body;
}

test.describe('allocation summary (E3-S3, E3-S4)', () => {
  test('every applicant is accounted for exactly once', async ({ request }) => {
    const a = await allocation(request);
    const s = a.summary;
    expect(s.applicants).toBe(fixtureApplicants().length);
    expect(s.placed + s.suggested + s.unplaced + s.waitlisted + s.excluded).toBe(s.applicants);
    expect(a.placements).toHaveLength(s.applicants);
  });

  test('choice ranks add up to the placed total', async ({ request }) => {
    const s = (await allocation(request)).summary;
    const byRank = s.byChoiceRank;
    expect(byRank[1] + byRank[2] + byRank[3]).toBe(s.placed);
  });

  test('a placed applicant always has a lot; excluded applicants have none', async ({ request }) => {
    const a = await allocation(request);
    for (const p of a.placements) {
      if (p.status === 'placed') expect(p.lotId, p.appId).not.toBeNull();
      if (p.status === 'excluded') expect(p.lotId, p.appId).toBeNull();
    }
  });

  test('excluded applicants are the inactive ones from the fixture', async ({ request }) => {
    const a = await allocation(request);
    const inactive = fixtureApplicants().filter((x) => !x.active).map((x) => x.id).sort();
    const excluded = a.placements.filter((p) => p.status === 'excluded').map((p) => p.appId).sort();
    expect(excluded).toEqual(inactive);
  });
});

test.describe('capacity and peaks (E3-S1, E3-S3)', () => {
  test('no shift exceeds general capacity, and the peak never passes 100%', async ({ request }) => {
    const a = await allocation(request);
    expect(a.summary.maxPeakPct).toBeLessThanOrEqual(1);
    for (const [id, lot] of Object.entries(a.lots)) {
      for (const vehicle of ['car', 'bike']) {
        const v = lot[vehicle];
        expect(v.over, `${id} ${vehicle} over capacity`).toBe(false);
        for (const shift of ['early', 'afternoon', 'night']) {
          expect(v.load[shift], `${id} ${vehicle} ${shift}`).toBeLessThanOrEqual(v.generalCap);
        }
      }
    }
  });

  test('risk flag is set at 90% or more of general capacity', async ({ request }) => {
    const a = await allocation(request);
    for (const lot of Object.values(a.lots)) {
      for (const vehicle of ['car', 'bike']) {
        const v = lot[vehicle];
        const peakRatio = Math.max(...Object.values(v.load)) / v.generalCap;
        expect(v.risk, `${lot.lotId} ${vehicle}`).toBe(peakRatio >= 0.9);
      }
    }
  });
});

test.describe('explanations (E3-S5)', () => {
  test('every placement has a one-sentence, non-empty reason', async ({ request }) => {
    const a = await allocation(request);
    for (const p of a.placements) {
      expect(p.reason, p.appId).toBeTruthy();
      expect(p.reason.trim(), p.appId).toMatch(/\.$/);
      expect(p.reason.match(/[.!?](\s|$)/g)?.length ?? 0, `${p.appId} is more than one sentence`).toBeLessThanOrEqual(1);
    }
  });
});
