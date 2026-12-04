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
 * Delivery status, checked on 2026-12-04.
 * A task not listed takes its story's status; a story not listed is 'To Do'.
 * Done = built, verified and its PR's checks green (the issue says which PR carries it to main).
 * Epics are derived from their stories. Update this map as work lands, then re-run
 * `npm run backlog:jira` and `npm run backlog:github`.
 * @type {Record<string, Status>}
 */
export const STATUS = {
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
      'E6-S1',
      'E6-S2',
      'E6-S3',
      'E7-S1',
      'E7-S2',
      'E7-S3',
      'E8-S1',
      'E8-S2',
      'E9-S1',
      'E9-S2',
      'E10-S1',
      'E10-S2',
      'E10-S3',
      'E10-S4',
      'E10-S5',
      'E10-S6',
      'E10-S7',
      'E10-S8',
    ].map((id) => [id, 'Done']),
  ),
  // The two-term data is built and stored; loading it into production waits for the admin.
  'E8-S3': 'In Progress',
  'E8-S3-T1': 'Done',
  'E8-S3-T2': 'Done',
  'E8-S3-T3': 'Done',
  'E8-S3-T4': 'To Do',
};

/** One line on where a story stands; shown in its GitHub issue. */
export const NOTES = {
  ...Object.fromEntries(
    ['E10-S1', 'E10-S2', 'E10-S3', 'E10-S4', 'E10-S5', 'E10-S6', 'E10-S7', 'E10-S8'].map((id) => [
      id,
      'Built and verified in PR #60 (all checks green; 12-step end-to-end run on a real server and MongoDB). Reaches main and production when #60 merges, after #50.',
    ]),
  ),
  'E6-S1':
    'T3 done in PR #60: 40 previews on a full 262-applicant term, 95th percentile under 500 ms, each answer matching its inputs.',
  'E7-S1':
    'Built and verified; #47 merged into the wrong base, so it reaches main through PR #50 (checks green).',
  'E7-S2': 'Built and verified; reaches main through PR #50 (checks green).',
  'E7-S3': 'Built and verified; reaches main through PR #50 (checks green).',
  'E8-S2':
    '`npm run uat` asserts UAT-1..7 in CI; the documented acceptance run is docs/VERIFICATION.md (PR #50).',
  'E8-S3':
    "Dataset, kit and database storage are built. T4 waits for the admin: run `npm run seed:two-terms` against the production database (the connection string is the admin's to use).",
  'E9-S2':
    'Live on Azure App Service since 2026-12-04 (deploy and live smoke test green, release v0.2.0). AWS deploys are paused (`DEPLOY_TARGET=azure`): an organisation IP allowlist blocks `/api/*` on the AWS CloudFront site.',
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
          note: NOTES[key] ?? null,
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
