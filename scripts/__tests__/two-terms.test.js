import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildTwoTerms } from '../../data/generator/twoTerms.js';

const DIR = resolve(import.meta.dirname, '../../data/samples/two-terms');
const files = buildTwoTerms();

describe('two-term synthetic dataset', () => {
  it('is deterministic for a seed and changes with the seed', () => {
    expect(buildTwoTerms()).toEqual(files);
    expect(buildTwoTerms({ seed: 7 })['2027-spring/applications.csv']).not.toBe(
      files['2027-spring/applications.csv'],
    );
  });

  it('matches the committed files (run `npm run gen:data` after changing the generator)', () => {
    for (const [rel, content] of Object.entries(files)) {
      expect(readFileSync(join(DIR, rel), 'utf8'), rel).toBe(content);
    }
  });

  it('holds no medical fields and no real-looking contact data in any CSV', () => {
    // campus_rules.json may *say* that no medical details are held; only the data files are checked.
    const all = Object.entries(files)
      .filter(([rel]) => rel.endsWith('.csv'))
      .map(([, c]) => c)
      .join('\n')
      .toLowerCase();
    for (const word of ['diagnos', 'medical', 'condition', 'disability type', '@', 'phone']) {
      expect(all.includes(word), word).toBe(false);
    }
  });
});
