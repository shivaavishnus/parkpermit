#!/usr/bin/env node
/**
 * Export docs/backlog to a CSV for Jira's CSV importer.
 *
 *   npm run backlog:jira            # writes docs/backlog/jira-import.csv
 *
 * One row per Epic (E1–E9), Story (E1-S1 …) and Subtask (E1-S1-T1 …), linked with
 * `Issue Id` / `Parent Id`. The backlog's four features become labels, because Jira has
 * no level above Epic by default. See docs/backlog/JIRA_IMPORT.md for the import steps.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BACKLOG = join(ROOT, 'docs/backlog');
const OUT = join(BACKLOG, 'jira-import.csv');

/**
 * Delivery status, checked against main on 2026-12-03 (E1–E6 built; CI green).
 * Anything not listed takes the status of its parent; stories default to 'To Do'.
 * Update this map as work lands, then re-run the export.
 */
const STATUS = {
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
  // CI runs lint, server tests, engine coverage, UAT and the data guard. No client-test,
  // build or secret-scan jobs; main is not branch-protected.
  'E9-S1': 'In Progress',
  'E9-S1-T1': 'In Progress',
  'E9-S1-T2': 'In Progress',
  'E9-S1-T3': 'To Do',
  'E9-S2': 'To Do',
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
const slug = (s) => s.replace(/^\d+-/, '');

/** Body text after the title and breadcrumb line, as paragraphs. */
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

/** Markdown links → Jira wiki text, without repository-relative URLs. */
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*(.+?)\*\*/g, '*$1*');

const rows = [];
let nextId = 1;
const add = (row) => {
  const issueId = nextId++;
  rows.push({ issueId, ...row });
  return issueId;
};

for (const featureDir of dirs(join(BACKLOG, 'features'))) {
  const featurePath = join(BACKLOG, 'features', featureDir);
  const featureMd = read(join(featurePath, 'README.md'));
  const feature = title(featureMd);
  const featureLabel = `feature-${slug(featureDir)}`;
  const featureSummary = body(featureMd).split('\n')[0];

  for (const epicDir of dirs(join(featurePath, 'epics'))) {
    const epicPath = join(featurePath, 'epics', epicDir);
    const epicMd = read(join(epicPath, 'README.md'));
    const epicHeading = title(epicMd);
    const epicKey = idOf(epicHeading);
    const storyDirs = dirs(join(epicPath, 'stories'));

    const stories = storyDirs.map((storyDir) => {
      const storyPath = join(epicPath, 'stories', storyDir);
      const md = read(join(storyPath, 'README.md'));
      const heading = title(md);
      const meta = md.match(/\*\*Story points\*\* (\d+) · \*\*UAT\*\* (.+)/);
      return {
        storyPath,
        md,
        key: idOf(heading),
        name: nameOf(heading),
        statement: body(md).split('\n')[0].trim(),
        points: meta ? Number(meta[1]) : '',
        uat: meta ? meta[2].trim() : '—',
        criteria: bullets(md, 'Acceptance criteria'),
      };
    });
    const epicPoints = stories.reduce((s, x) => s + (x.points || 0), 0);
    const epicStatuses = stories.map((s) => STATUS[s.key] ?? 'To Do');
    const epicStatus = epicStatuses.every((s) => s === 'Done')
      ? 'Done'
      : epicStatuses.every((s) => s === 'To Do')
        ? 'To Do'
        : 'In Progress';

    const epicId = add({
      type: 'Epic',
      summary: epicHeading,
      epicName: epicHeading,
      description: [
        `${feature}: ${featureSummary}`,
        '',
        `*Stories:* ${stories.length} · *Story points:* ${epicPoints}`,
        ...stories.map((s) => `* ${s.key} · ${s.name} (${s.points} SP)`),
        '',
        `Source: docs/backlog/features/${featureDir}/epics/${epicDir}/README.md`,
      ].join('\n'),
      points: '',
      status: epicStatus,
      labels: ['parkpermit', featureLabel, epicKey],
    });

    for (const s of stories) {
      const uatLabels =
        s.uat === 'all'
          ? ['uat-all']
          : s.uat
              .split(',')
              .map((u) => u.trim())
              .filter((u) => /^\d+$/.test(u))
              .map((u) => `uat-${u}`);
      const storyStatus = STATUS[s.key] ?? 'To Do';
      const storyId = add({
        parentId: epicId,
        type: 'Story',
        summary: `${s.key} · ${s.name}`,
        description: [
          plain(s.statement),
          '',
          'h3. Acceptance criteria',
          ...s.criteria.map((c) => `* ${plain(c)}`),
          '',
          `*UAT:* ${s.uat} · *Epic:* ${epicHeading}`,
          `Source: ${s.storyPath.slice(ROOT.length + 1)}/README.md`,
        ].join('\n'),
        points: s.points,
        status: storyStatus,
        labels: ['parkpermit', featureLabel, epicKey, ...uatLabels],
      });

      for (const taskFile of files(join(s.storyPath, 'tasks'))) {
        const md = read(join(s.storyPath, 'tasks', taskFile));
        const heading = title(md);
        const key = idOf(heading);
        add({
          parentId: storyId,
          type: 'Subtask',
          summary: `${key} · ${nameOf(heading)}`,
          description: `${plain(body(md))}\n\nStory: ${s.key} · ${s.name}`,
          points: '',
          status: STATUS[key] ?? storyStatus,
          labels: ['parkpermit', featureLabel, epicKey],
        });
      }
    }
  }
}

const maxLabels = Math.max(...rows.map((r) => r.labels.length));
const header = [
  'Issue Id',
  'Parent Id',
  'Issue Type',
  'Summary',
  'Description',
  'Story Points',
  'Epic Name',
  'Status',
  ...Array(maxLabels).fill('Labels'),
];
const esc = (v) => {
  const s = String(v ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const lines = [
  header.join(','),
  ...rows.map((r) =>
    [
      r.issueId,
      r.parentId ?? '',
      r.type,
      r.summary,
      r.description,
      r.points,
      r.epicName ?? '',
      r.status,
      ...Array.from({ length: maxLabels }, (_, i) => r.labels[i] ?? ''),
    ]
      .map(esc)
      .join(','),
  ),
];
writeFileSync(OUT, lines.join('\n') + '\n');

const count = (t) => rows.filter((r) => r.type === t).length;
const points = rows.reduce((s, r) => s + (Number(r.points) || 0), 0);
const byStatus = rows
  .filter((r) => r.type === 'Story')
  .reduce((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});
console.log(
  `Wrote ${OUT.slice(ROOT.length + 1)}: ${count('Epic')} epics, ${count('Story')} stories, ` +
    `${count('Subtask')} subtasks, ${points} story points.`,
);
console.log(`Stories by status: ${JSON.stringify(byStatus)}`);
