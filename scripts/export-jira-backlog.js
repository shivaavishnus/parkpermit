#!/usr/bin/env node
/**
 * Export docs/backlog to a CSV for Jira's CSV importer.
 *
 *   npm run backlog:jira            # writes docs/backlog/jira-import.csv
 *
 * One row per Epic (E1–E9), Story (E1-S1 …) and Subtask (E1-S1-T1 …), linked with
 * `Issue Id` / `Parent Id`. The backlog's four features become labels, because Jira has
 * no level above Epic by default. Status comes from STATUS in scripts/lib/backlog.js.
 * See docs/backlog/JIRA_IMPORT.md for the import steps.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BACKLOG, ROOT, loadBacklog, uatLabels } from './lib/backlog.js';

const OUT = join(BACKLOG, 'jira-import.csv');

/** Markdown links → plain text; bold → Jira wiki bold. */
const plain = (s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*(.+?)\*\*/g, '*$1*');

const rows = [];
let nextId = 1;
const add = (row) => {
  const issueId = nextId++;
  rows.push({ issueId, ...row });
  return issueId;
};

for (const epic of loadBacklog()) {
  const epicId = add({
    type: 'Epic',
    summary: epic.heading,
    epicName: epic.heading,
    description: [
      `${epic.feature.name}: ${epic.feature.summary}`,
      '',
      `*Stories:* ${epic.stories.length} · *Story points:* ${epic.points}`,
      ...epic.stories.map((s) => `* ${s.key} · ${s.name} (${s.points} SP)`),
      '',
      `Source: ${epic.path}`,
    ].join('\n'),
    points: '',
    status: epic.status,
    labels: ['parkpermit', epic.feature.label, epic.key],
  });

  for (const s of epic.stories) {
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
        `*UAT:* ${s.uat} · *Epic:* ${epic.heading}`,
        `Source: ${s.path}`,
      ].join('\n'),
      points: s.points ?? '',
      status: s.status,
      labels: ['parkpermit', epic.feature.label, epic.key, ...uatLabels(s.uat)],
    });

    for (const t of s.tasks) {
      add({
        parentId: storyId,
        type: 'Subtask',
        summary: `${t.key} · ${t.name}`,
        description: `${plain(t.description)}\n\nStory: ${s.key} · ${s.name}`,
        points: '',
        status: t.status,
        labels: ['parkpermit', epic.feature.label, epic.key],
      });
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
