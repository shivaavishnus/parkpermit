import { describe, it, expect } from 'vitest';
import {
  ordinal,
  shiftLabel,
  unmetReason,
  placementReason,
  cleanNote,
  UNMET_CAUSE,
} from '../../src/engine/reasons.js';
import { allocationConfig } from '../../src/config/allocation.js';

describe('ordinal', () => {
  it('spells out 1st-5th and falls back to Nth beyond that', () => {
    expect(ordinal(1)).toBe('first');
    expect(ordinal(3)).toBe('third');
    expect(ordinal(9)).toBe('9th');
  });
});

describe('shiftLabel', () => {
  it('labels varies as full-day', () => {
    expect(shiftLabel('varies', allocationConfig)).toBe('full-day');
  });

  it('labels a fixed shift with its window hours', () => {
    expect(shiftLabel('early', allocationConfig)).toBe('early (05:00-13:00)');
  });
});

describe('unmetReason', () => {
  const base = { lotName: 'Library Lot', rank: 1, shift: 'early', vehicle: 'car' };

  it("names the applicant's own lot and choice rank", () => {
    const r = unmetReason({ ...base, cause: UNMET_CAUSE.EARLIER_CHOICE }, allocationConfig);
    expect(r).toMatch(/^Library Lot \(your first choice\)/);
  });

  it('gives a distinct sentence per unmet cause', () => {
    const causes = Object.values(UNMET_CAUSE);
    const sentences = causes.map((cause) => unmetReason({ ...base, cause }, allocationConfig));
    expect(new Set(sentences).size).toBe(causes.length);
  });

  it('mentions no other applicant by name or id', () => {
    const r = unmetReason({ ...base, cause: UNMET_CAUSE.HIGHER_PRIORITY }, allocationConfig);
    expect(r).not.toMatch(/APP-\d+/);
  });
});

function applicant(overrides = {}) {
  return {
    appId: 'APP-0001',
    shift: 'early',
    windows: ['early'],
    accessibility: false,
    dataFlags: [],
    prefs: ['LOT-A'],
    ...overrides,
  };
}
function placement(overrides = {}) {
  return {
    lotId: 'LOT-A',
    bayType: 'general',
    status: 'placed',
    choiceRank: 1,
    unmet: [],
    ...overrides,
  };
}
const lotNameOf = (id) => ({ 'LOT-A': 'Library Lot', 'LOT-B': 'Science Lot' })[id] ?? id;

describe('placementReason', () => {
  it('gives an excluded applicant a reason naming no one else', () => {
    const r = placementReason({
      placement: placement({ status: 'excluded', lotId: null }),
      applicant: applicant(),
      lotNameOf,
      pool: null,
      config: allocationConfig,
    });
    expect(r).toMatch(/no longer on campus/);
  });

  it('gives an unplaced applicant a reason that differs for accessibility holders', () => {
    const general = placementReason({
      placement: placement({ status: 'unplaced', lotId: null, bayType: 'none', choiceRank: null }),
      applicant: applicant(),
      lotNameOf,
      pool: null,
      config: allocationConfig,
    });
    expect(general).toMatch(/No lot had space/);

    const holder = placementReason({
      placement: placement({ status: 'unplaced', lotId: null, bayType: 'none', choiceRank: null }),
      applicant: applicant({ accessibility: true }),
      lotNameOf,
      pool: null,
      config: allocationConfig,
    });
    expect(holder).toMatch(/No accessible bay was free/);
  });

  it('gives a suggested placement a pending-review reason', () => {
    const r = placementReason({
      placement: placement({
        status: 'suggested',
        choiceRank: null,
        unmet: [{ lotId: 'LOT-B', rank: 1 }],
      }),
      applicant: applicant(),
      lotNameOf,
      pool: null,
      config: allocationConfig,
    });
    expect(r).toMatch(/pending administrator review/);
  });

  it("gives an accessible placement a campus-policy reason and never mentions other applicants' accessibility", () => {
    const r = placementReason({
      placement: placement({ bayType: 'accessible' }),
      applicant: applicant({ accessibility: true }),
      lotNameOf,
      pool: null,
      config: allocationConfig,
    });
    expect(r).toMatch(/accessible bay at Library Lot/);
    expect(r).toMatch(/campus accessibility policy/);
  });

  it('explains a first-choice placement with space available', () => {
    const r = placementReason({
      placement: placement(),
      applicant: applicant(),
      lotNameOf,
      pool: { shared: false },
      config: allocationConfig,
    });
    expect(r).toMatch(/your first choice/);
    expect(r).toMatch(/has space for/);
  });

  it('mentions shift sharing when the pool is shared and the applicant has a single window', () => {
    const r = placementReason({
      placement: placement(),
      applicant: applicant(),
      lotNameOf,
      pool: { shared: true },
      config: allocationConfig,
    });
    expect(r).toMatch(/share bays with people on other shifts/);
  });

  it('explains a non-first-choice placement by naming the earlier unmet choice', () => {
    const r = placementReason({
      placement: placement({ choiceRank: 2, unmet: [{ lotId: 'LOT-A', rank: 1 }] }),
      applicant: applicant({ prefs: ['LOT-A', 'LOT-B'] }),
      lotNameOf,
      pool: { shared: false },
      config: allocationConfig,
    });
    expect(r).toMatch(/your second choice/);
    expect(r).toMatch(/Library Lot had no space left/);
  });

  it('appends the varies suffix when HOURS_VARIES is flagged', () => {
    const r = placementReason({
      placement: placement(),
      applicant: applicant({ dataFlags: ['HOURS_VARIES'] }),
      lotNameOf,
      pool: { shared: false },
      config: allocationConfig,
    });
    expect(r).toMatch(/hours listed as "varies" were treated as full day/);
  });

  it('appends the same-lot suffix when SAME_LOT_ALL_CHOICES is flagged', () => {
    const r = placementReason({
      placement: placement(),
      applicant: applicant({ dataFlags: ['SAME_LOT_ALL_CHOICES'], prefs: ['LOT-A'] }),
      lotNameOf,
      pool: { shared: false },
      config: allocationConfig,
    });
    expect(r).toMatch(/you listed Library Lot for every choice/);
  });
});

describe('cleanNote', () => {
  it('trims, collapses whitespace, and strips trailing punctuation', () => {
    expect(cleanNote('  hello   world.  ')).toBe('hello world');
  });

  it('caps length at 200 characters', () => {
    expect(cleanNote('x'.repeat(500)).length).toBeLessThanOrEqual(200);
  });

  it('treats null/undefined as an empty note', () => {
    expect(cleanNote(null)).toBe('');
    expect(cleanNote(undefined)).toBe('');
  });
});
