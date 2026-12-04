import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRng, seedFrom } from '../../.claude/skills/synthetic-data-kit/lib/rng.js';
import {
  addDays,
  hhmm,
  inSpan,
  minutesOf,
  roundTo,
  weekdays,
} from '../../.claude/skills/synthetic-data-kit/lib/time.js';
import { parseCsv, toCsv } from '../../.claude/skills/synthetic-data-kit/lib/csv.js';
import {
  covers,
  inRange,
  oneOf,
  references,
  unique,
} from '../../.claude/skills/synthetic-data-kit/lib/integrity.js';
import { checkFolder, recordFiles } from '../../.claude/skills/synthetic-data-kit/lib/manifest.js';
import { personName } from '../../.claude/skills/synthetic-data-kit/lib/names.js';

describe('rng', () => {
  it('is deterministic per seed and differs across seeds', () => {
    const a = createRng(7);
    const b = createRng(7);
    const c = createRng(8);
    const draw = (r) => Array.from({ length: 5 }, () => r.next());
    expect(draw(a)).toEqual(draw(b));
    expect(draw(createRng(7))).not.toEqual(draw(c));
    expect(seedFrom('orders')).toBe(seedFrom('orders'));
  });

  it('keeps forked streams independent of draws elsewhere', () => {
    const first = createRng(1).fork('people').int(1, 1e6);
    const r = createRng(1);
    r.next();
    r.next();
    expect(r.fork('people').int(1, 1e6)).toBe(first);
  });

  it('respects bounds, weights and sampling rules', () => {
    const r = createRng(3);
    const ints = Array.from({ length: 500 }, () => r.int(2, 4));
    expect(Math.min(...ints)).toBe(2);
    expect(Math.max(...ints)).toBe(4);
    const picks = Array.from({ length: 2000 }, () =>
      r.weighted([
        ['a', 9],
        ['b', 1],
      ]),
    );
    expect(picks.filter((x) => x === 'a').length).toBeGreaterThan(1600);
    expect(new Set(r.sample([1, 2, 3, 4, 5], 3)).size).toBe(3);
    const n = Array.from({ length: 200 }, () => r.normal(10, 50, 0, 20));
    expect(Math.min(...n)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...n)).toBeLessThanOrEqual(20);
  });
});

describe('time', () => {
  it('formats, parses, rounds and wraps', () => {
    expect(hhmm(330)).toBe('05:30');
    expect(hhmm(1500)).toBe('01:00');
    expect(minutesOf('21:15')).toBe(1275);
    expect(roundTo(347, 15)).toBe(345);
    expect(inSpan(60, 1260, 300)).toBe(true);
    expect(inSpan(600, 1260, 300)).toBe(false);
    expect(weekdays('2027-03-05', '2027-03-08')).toEqual(['2027-03-05', '2027-03-08']);
    expect(addDays('2027-02-27', 2)).toBe('2027-03-01');
  });
});

describe('csv', () => {
  it('round-trips quotes, commas and newlines', () => {
    const rows = [
      { a: 'x,y', b: 'say "hi"', c: 'line1\nline2' },
      { a: '', b: '1', c: '2' },
    ];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
  });
});

describe('integrity', () => {
  const parents = [{ id: 'P1' }, { id: 'P2' }];
  it('finds duplicates, orphans, bad enums and ranges', () => {
    expect(unique([{ k: 1 }, { k: 1 }], 'k').ok).toBe(false);
    expect(references([{ p: 'P3' }], 'p', parents, 'id').ok).toBe(false);
    expect(references([{ p: '' }], 'p', parents, 'id', { optional: true }).ok).toBe(true);
    expect(oneOf([{ v: 'x' }], 'v', ['a']).ok).toBe(false);
    expect(inRange([{ n: '5' }], 'n', 0, 4).ok).toBe(false);
    expect(covers('edge case', 0).ok).toBe(false);
  });
});

describe('manifest', () => {
  it('flags unknown and edited files', () => {
    const root = mkdtempSync(join(tmpdir(), 'kit-'));
    try {
      mkdirSync(join(root, 'sub'));
      writeFileSync(join(root, 'sub', 'a.csv'), 'x\n1\n');
      recordFiles(root, [join(root, 'sub', 'a.csv')]);
      expect(checkFolder(root)).toEqual([]);
      writeFileSync(join(root, 'sub', 'a.csv'), 'x\n2\n');
      writeFileSync(join(root, 'real.csv'), 'name\nsomeone\n');
      expect(checkFolder(root).sort()).toEqual([
        'edited after generation: sub/a.csv',
        'not produced by the generator: real.csv',
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('names', () => {
  it('builds two-part invented names deterministically', () => {
    expect(personName(createRng(5))).toBe(personName(createRng(5)));
    expect(personName(createRng(5))).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
  });
});
