import { describe, expect, it } from 'vitest';
import { nextVersion, parseCommit, renderNotes } from '../lib/release-notes.js';

const c = (subject, body = '', sha = 'a1b2c3d4e5f6') => parseCommit({ sha, subject, body });

describe('parseCommit', () => {
  it('reads type, scope, PR number and story IDs', () => {
    const p = c(
      'feat(client): redesign the admin UI (#41)',
      'Implements E4-S1 and E4-S2.\nE4-S1 again',
    );
    expect(p).toMatchObject({
      type: 'feat',
      scope: 'client',
      description: 'redesign the admin UI',
      pr: '41',
      breaking: false,
      stories: ['E4-S1', 'E4-S2'],
    });
  });

  it('detects breaking changes from ! and from the footer', () => {
    expect(c('feat(api)!: drop v1 routes').breaking).toBe(true);
    expect(c('fix: tighten validation', 'BREAKING CHANGE: lots.csv needs dist_E').breaking).toBe(
      true,
    );
  });

  it('files non-conventional and unknown types under other, keeping the full subject', () => {
    expect(c('Merge branch main into feature')).toMatchObject({
      type: 'other',
      description: 'Merge branch main into feature',
    });
    expect(c('wip: something')).toMatchObject({ type: 'other', description: 'wip: something' });
  });
});

describe('nextVersion', () => {
  it.each([
    [null, ['fix: a'], 'v0.1.0'],
    ['v0.1.0', ['fix: a'], 'v0.1.1'],
    ['v0.1.3', ['feat: a', 'fix: b'], 'v0.2.0'],
    ['v0.4.0', ['feat!: a'], 'v0.5.0'],
    ['v1.2.3', ['fix: a'], 'v1.2.4'],
    ['v1.2.3', ['feat: a'], 'v1.3.0'],
    ['v1.2.3', ['refactor!: a'], 'v2.0.0'],
    ['not-a-version', ['fix: a'], 'v0.1.0'],
  ])('%s + %j → %s', (tag, subjects, expected) => {
    expect(
      nextVersion(
        tag,
        subjects.map((s) => c(s)),
      ),
    ).toBe(expected);
  });
});

describe('renderNotes', () => {
  const commits = [
    c('feat(client): redesign the admin UI (#41)', 'E4-S1'),
    c('ci: deploy main to AWS (#42)', 'E9-S2 and E9-S1'),
    c('fix(server)!: reject direct API calls', '', 'ffffeeee0000'),
    c('docs: explain deployment'),
  ];
  const md = renderNotes({
    title: 'v0.2.0',
    date: '2026-12-03',
    commits,
    repoUrl: 'https://github.com/o/r',
    previousTag: 'v0.1.0',
    compareTo: 'v0.2.0',
    deployment: 'Production · https://example.cloudfront.net',
  });

  it('has a heading, deployment line and a summary count', () => {
    expect(md).toMatch(/^## v0\.2\.0 — 2026-12-03\n/);
    expect(md).toContain('**Deployment:** Production · https://example.cloudfront.net');
    expect(md).toContain(
      '4 changes: 1 features, 1 bug fixes, 1 documentation, 1 ci and deployment.',
    );
  });

  it('groups by section in a fixed order, with PR links, commit links and stories', () => {
    expect(md.indexOf('### ⚠ Breaking changes')).toBeLessThan(md.indexOf('### Features'));
    expect(md.indexOf('### Features')).toBeLessThan(md.indexOf('### Bug fixes'));
    expect(md).toContain(
      '- **client:** redesign the admin UI ([#41](https://github.com/o/r/pull/41)) · E4-S1',
    );
    expect(md).toContain(
      '- **server:** reject direct API calls ([ffffeee](https://github.com/o/r/commit/ffffeeee0000))',
    );
    expect(md).toContain('### Backlog stories\n\nE4-S1, E9-S1, E9-S2');
    expect(md).toContain('**Full changelog:** https://github.com/o/r/compare/v0.1.0...v0.2.0');
  });

  it('says so when nothing changed', () => {
    expect(renderNotes({ title: 'v0.2.1', date: '2026-12-04', commits: [] })).toContain(
      'No changes since the last release.',
    );
  });
});
