/**
 * Read docs/backlog (features → epics → stories → tasks) into plain objects.
 * Shared by scripts/export-jira-backlog.js and scripts/sync-github-backlog.js.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const BACKLOG = join(ROOT, 'docs/backlog');

/** @typedef {'To Do'|'In Progress'|'Done'} Status */

/**
 * Delivery status, checked against main on 2026-12-03 (E1–E6 built; CI green).
 * A task not listed takes its story's status; a story not listed is 'To Do'.
 * Epics are derived from their stories. Update this map as work lands, then re-run
 * `npm run backlog:jira` and `npm run backlog:github`.
 * @type {Record<string, Status>}
 */
export const STATUS = {
  // Built, tested and merged.
  ...Object.fromEntries(
    [
      'E1-S1',
      'E1-S2',
      'E2-S1',
      'E2-S2',
      'E2-S3',
      'E3-S1',
      'E3-S2',
      'E3-S3',
      'E3-S4',
      'E3-S5',
      'E4-S1',
      'E4-S2',
      'E4-S3',
      'E4-S4',
      'E5-S1',
      'E5-S2',
      'E6-S2',
      'E6-S3',
      'E8-S1',
    ].map((id) => [id, 'Done']),
  ),
  // Preview API and live bars exist; no 500 ms measurement or rapid-change check yet.
  'E6-S1': 'In Progress',
  'E6-S1-T1': 'Done',
  'E6-S1-T2': 'Done',
  'E6-S1-T3': 'To Do',
  // Approval and finalize/export routes do not exist yet.
  'E7-S1': 'To Do',
  'E7-S2': 'To Do',
  // Moves and decisions write AuditEvents; upload, run, approve and finalize do not; no audit screen.
  'E7-S3': 'In Progress',
  'E7-S3-T1': 'In Progress',
  'E7-S3-T2': 'In Progress',
  'E7-S3-T3': 'To Do',
  // `npm run uat` asserts UAT-1..7 in CI; the PR result table is not produced yet.
  'E8-S2': 'In Progress',
  'E8-S2-T1': 'Done',
  'E8-S2-T2': 'Done',
  'E8-S2-T3': 'To Do',
  // E9 · CI/CD — #42 merged to main (2026-12-03); release v0.1.0 published by the pipeline.
  // E9-S1 is done: CI on every push, coverage/build gates, main protected with required checks.
  // E9-S2 moves to Done after the one-time AWS setup and the first green deploy + live smoke test.
  'E9-S1': 'Done',
  'E9-S1-T1': 'Done', // lint, server/client/script tests, UAT, data guard, secret scan on every push
  'E9-S1-T2': 'Done', // engine coverage gate, client + Lambda build and Lambda smoke test
  'E9-S1-T3': 'Done', // main protected: Lint, Server tests, Client tests, Build, Secret scan required
  'E9-S2': 'In Progress',
  'E9-S2-T1': 'In Progress', // deploy job + CloudFormation ready; needs the one-time AWS setup
  'E9-S2-T2': 'Done', // guard job, production environment limited to main (configured), OIDC trust
  'E9-S2-T3': 'In Progress', // post-deploy smoke step written; runs on the first AWS deploy
  'E9-S2-T4': 'Done', // release-notes preview per push and GitHub Release per main push
};

const dirs = (p) =>
  readdirSync(p, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
const files = (p) =>
  readdirSync(p)
    .filter((f) => f.endsWith('.md'))
    .sort();
const read = (p) => readFileSync(p, 'utf8');
const title = (md) => md.match(/^# (.+)$/m)[1].trim();
const idOf = (heading) => heading.split(' · ')[0].trim();
const nameOf = (heading) => heading.split(' · ').slice(1).join(' · ').trim();
const rel = (p) => p.slice(ROOT.length + 1);

/** Body text after the title and breadcrumb line. */
function body(md) {
  return md
    .split('\n')
    .filter((l) => !l.startsWith('# ') && !/^\[.+\]\(.+\)/.test(l))
    .join('\n')
    .trim();
}

/** Markdown section `## name` → its bullet items. */
function bullets(md, name) {
  const m = md.match(new RegExp(`## ${name}\\n([\\s\\S]*?)(?=\\n## |$)`));
  return m ? [...m[1].matchAll(/^- (.+)$/gm)].map((x) => x[1].trim()) : [];
}

/** Rolls child statuses up: all Done → Done, all To Do → To Do, else In Progress. */
export function rollUp(statuses) {
  if (statuses.every((s) => s === 'Done')) return 'Done';
  if (statuses.every((s) => s === 'To Do')) return 'To Do';
  return 'In Progress';
}

/** UAT text from a story ("1, 2, 3", "all", "—") → label names. */
export function uatLabels(uat) {
  if (uat === 'all') return ['uat-all'];
  return uat
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^\d+$/.test(u))
    .map((u) => `uat-${u}`);
}

/** Load the whole backlog with statuses resolved. */
export function loadBacklog() {
  const epics = [];
  for (const featureDir of dirs(join(BACKLOG, 'features'))) {
    const featurePath = join(BACKLOG, 'features', featureDir);
    const featureMd = read(join(featurePath, 'README.md'));
    const feature = {
      name: title(featureMd),
      label: `feature-${featureDir.replace(/^\d+-/, '')}`,
      summary: body(featureMd).split('\n')[0],
    };

    for (const epicDir of dirs(join(featurePath, 'epics'))) {
      const epicPath = join(featurePath, 'epics', epicDir);
      const heading = title(read(join(epicPath, 'README.md')));

      const stories = dirs(join(epicPath, 'stories')).map((storyDir) => {
        const storyPath = join(epicPath, 'stories', storyDir);
        const md = read(join(storyPath, 'README.md'));
        const storyHeading = title(md);
        const key = idOf(storyHeading);
        const meta = md.match(/\*\*Story points\*\* (\d+) · \*\*UAT\*\* (.+)/);
        const status = STATUS[key] ?? 'To Do';
        const tasks = files(join(storyPath, 'tasks')).map((f) => {
          const tmd = read(join(storyPath, 'tasks', f));
          const taskHeading = title(tmd);
          const taskKey = idOf(taskHeading);
          return {
            key: taskKey,
            name: nameOf(taskHeading),
            description: body(tmd),
            status: STATUS[taskKey] ?? status,
            path: rel(join(storyPath, 'tasks', f)),
          };
        });
        return {
          key,
          name: nameOf(storyHeading),
          statement: body(md).split('\n')[0].trim(),
          points: meta ? Number(meta[1]) : null,
          uat: meta ? meta[2].trim() : '—',
          criteria: bullets(md, 'Acceptance criteria'),
          status,
          tasks,
          path: rel(join(storyPath, 'README.md')),
        };
      });

      epics.push({
        key: idOf(heading),
        name: nameOf(heading),
        heading,
        feature,
        stories,
        points: stories.reduce((s, x) => s + (x.points ?? 0), 0),
        status: rollUp(stories.map((s) => s.status)),
        path: rel(join(epicPath, 'README.md')),
      });
    }
  }
  return epics;
}
