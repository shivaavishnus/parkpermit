#!/usr/bin/env node
/**
 * Sync docs/backlog to GitHub: issues, labels, sub-issues and a Projects board.
 *
 *   npm run backlog:github -- --dry-run      # print the plan, change nothing
 *   npm run backlog:github                   # issues + labels + sub-issues (needs `repo` scope)
 *   npm run backlog:github -- --project      # also the "ParkPermit MVP" project board
 *                                            # (needs: gh auth refresh -s project)
 *
 * Epics (E1–E9) and stories (E1-S1 …) become issues; each story is a sub-issue of its epic.
 * Tasks become a checklist in the story. Done stories and epics are closed. Re-running
 * updates issues in place, matched by the backlog ID at the start of the title, so edit the
 * Markdown backlog (and STATUS in scripts/lib/backlog.js) rather than the issues.
 * Uses the GitHub CLI (`gh`) for authentication.
 */
import { execFileSync } from 'node:child_process';
import { loadBacklog, uatLabels } from './lib/backlog.js';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const WITH_PROJECT = args.includes('--project');
const PROJECT_TITLE = 'ParkPermit MVP';
const SYNC_NOTE =
  'Synced from the Markdown backlog by `npm run backlog:github`. Edit the backlog, not this issue.';

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Call `gh api`. `body` is sent as JSON. Returns parsed JSON (or null). */
function gh(path, { method = 'GET', body, paginate = false } = {}) {
  const argv = ['api', path, '--method', method];
  if (paginate) argv.push('--paginate', '--slurp');
  if (body) argv.push('--input', '-');
  const out = execFileSync('gh', argv, {
    input: body ? JSON.stringify(body) : undefined,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 64 * 1024 * 1024,
  });
  if (method !== 'GET') sleep(400); // stay under GitHub's secondary rate limits
  if (!out.trim()) return null;
  const json = JSON.parse(out);
  return paginate ? json.flat() : json;
}

function graphql(query, variables = {}) {
  const res = gh('graphql', { method: 'POST', body: { query, variables } });
  if (res.errors?.length) throw new Error(res.errors.map((e) => e.message).join('; '));
  return res.data;
}

/** Run `fn`; treat an HTTP 422 "already exists" style error as success. */
function tolerate422(fn) {
  try {
    return fn();
  } catch (err) {
    if (/HTTP 422/.test(String(err.stderr ?? err.message))) return null;
    throw err;
  }
}

const repo = execFileSync(
  'gh',
  ['repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner'],
  {
    encoding: 'utf8',
  },
).trim();
const [owner] = repo.split('/');
const blob = (path) => `https://github.com/${repo}/blob/main/${path}`;
const epics = loadBacklog();

// ---------- Labels ----------
const LABELS = {
  epic: ['5319e7', 'Backlog epic (E1–E9)'],
  story: ['0e8a16', 'Backlog user story'],
  ...Object.fromEntries(
    [...new Set(epics.map((e) => e.feature.label))].map((l) => [
      l,
      ['1d76db', `Backlog feature: ${epics.find((e) => e.feature.label === l).feature.name}`],
    ]),
  ),
  ...Object.fromEntries(epics.map((e) => [e.key, ['bfd4f2', `${e.key} · ${e.name}`]])),
  ...Object.fromEntries(
    [...new Set(epics.flatMap((e) => e.stories.flatMap((s) => uatLabels(s.uat))))]
      .sort()
      .map((l) => [
        l,
        ['fbca04', l === 'uat-all' ? 'Supports all UAT cases' : `Supports ${l.toUpperCase()}`],
      ]),
  ),
};

// ---------- Issue bodies ----------
const check = (status) => (status === 'Done' ? 'x' : ' ');
const statusLine = (status) =>
  ({ Done: '✅ Done', 'In Progress': '🔄 In Progress', 'To Do': '⬜ To Do' })[status];
const mdLinks = (s) =>
  s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, text, href) =>
    /^https?:/.test(href) ? `[${text}](${href})` : text,
  );

function storyBody(epic, epicNumber, s) {
  return [
    `> ${mdLinks(s.statement)}`,
    '',
    `**Epic:** ${epicNumber ? `#${epicNumber}` : epic.heading} · **Story points:** ${s.points ?? '—'} · **UAT:** ${s.uat} · **Status:** ${statusLine(s.status)}`,
    '',
    ...(s.note ? [`**Current state:** ${s.note}`, ''] : []),
    '### Acceptance criteria',
    '',
    ...s.criteria.map((c) => `- ${mdLinks(c)}`),
    '',
    '### Tasks',
    '',
    ...s.tasks.map(
      (t) =>
        `- [${check(t.status)}] **${t.key} · ${t.name}**${t.status === 'In Progress' ? ' _(in progress)_' : ''}: ${mdLinks(t.description).replace(/\s*\n\s*/g, ' ')}`,
    ),
    '',
    '---',
    `<sub>Source: [${s.path}](${blob(s.path)}) · ${SYNC_NOTE}</sub>`,
  ].join('\n');
}

function epicBody(epic, storyNumbers) {
  return [
    `**Feature:** ${epic.feature.name}: ${epic.feature.summary}`,
    '',
    `**Stories:** ${epic.stories.length} · **Story points:** ${epic.points} · **Status:** ${statusLine(epic.status)}`,
    '',
    '| Story | SP | UAT | Status |',
    '| --- | ---: | --- | --- |',
    ...epic.stories.map(
      (s) =>
        `| ${storyNumbers[s.key] ? `#${storyNumbers[s.key]}` : `${s.key} · ${s.name}`} | ${s.points ?? '—'} | ${s.uat} | ${statusLine(s.status)} |`,
    ),
    '',
    '---',
    `<sub>Source: [${epic.path}](${blob(epic.path)}) · ${SYNC_NOTE}</sub>`,
  ].join('\n');
}

// ---------- Existing issues, by backlog key ----------
const existing = new Map();
for (const i of gh(`repos/${repo}/issues?state=all&per_page=100`, { paginate: true })) {
  if (i.pull_request) continue;
  const key = i.title.split(' · ')[0].trim();
  if (/^E\d+(-S\d+)?$/.test(key) && !existing.has(key)) existing.set(key, i);
}

/** Create or update one issue so it matches `want`; returns the issue. */
function upsert(key, want) {
  const have = existing.get(key);
  const state = want.status === 'Done' ? 'closed' : 'open';
  if (DRY) {
    console.log(`${have ? `update #${have.number}` : 'create'}  ${want.title}  [${state}]`);
    return have ?? { number: null, id: null, node_id: null, title: want.title };
  }
  let issue;
  if (!have) {
    issue = gh(`repos/${repo}/issues`, {
      method: 'POST',
      body: { title: want.title, body: want.body, labels: want.labels },
    });
    console.log(`created #${issue.number}  ${want.title}`);
  } else {
    issue = have;
  }
  const sameLabels =
    have && [...have.labels.map((l) => l.name)].sort().join() === [...want.labels].sort().join();
  if (
    !have ||
    have.body !== want.body ||
    have.title !== want.title ||
    !sameLabels ||
    have.state !== state
  ) {
    issue = gh(`repos/${repo}/issues/${issue.number}`, {
      method: 'PATCH',
      body: {
        title: want.title,
        body: want.body,
        labels: want.labels,
        state,
        ...(state === 'closed' ? { state_reason: 'completed' } : {}),
      },
    });
    if (have) console.log(`updated #${issue.number}  ${want.title}  [${state}]`);
  }
  existing.set(key, issue);
  return issue;
}

// ---------- 1. Labels ----------
if (DRY) console.log(`Would ensure ${Object.keys(LABELS).length} labels.`);
else
  for (const [name, [color, description]] of Object.entries(LABELS)) {
    const made = tolerate422(() =>
      gh(`repos/${repo}/labels`, { method: 'POST', body: { name, color, description } }),
    );
    if (!made)
      gh(`repos/${repo}/labels/${encodeURIComponent(name)}`, {
        method: 'PATCH',
        body: { color, description },
      });
  }

// ---------- 2. Epics, then stories, then epic bodies with story numbers ----------
// Story numbers already on GitHub, so a re-run writes the final epic body in one pass.
const knownStoryNumbers = Object.fromEntries(
  [...existing].filter(([k]) => k.includes('-S')).map(([k, i]) => [k, i.number]),
);
const epicIssues = {};
for (const e of epics)
  epicIssues[e.key] = upsert(e.key, {
    title: e.heading,
    body: epicBody(e, knownStoryNumbers),
    labels: ['epic', e.feature.label, e.key],
    status: e.status,
  });

const storyIssues = {};
for (const e of epics)
  for (const s of e.stories)
    storyIssues[s.key] = upsert(s.key, {
      title: `${s.key} · ${s.name}`,
      body: storyBody(e, epicIssues[e.key].number, s),
      labels: ['story', e.feature.label, e.key, ...uatLabels(s.uat)],
      status: s.status,
    });

const numbers = Object.fromEntries(Object.entries(storyIssues).map(([k, i]) => [k, i.number]));
for (const e of epics)
  if (!DRY)
    upsert(e.key, {
      title: e.heading,
      body: epicBody(e, numbers),
      labels: ['epic', e.feature.label, e.key],
      status: e.status,
    });

// ---------- 3. Sub-issues: story under epic ----------
if (!DRY) {
  let linked = 0;
  for (const e of epics) {
    const epicNo = epicIssues[e.key].number;
    const already = new Set(
      gh(`repos/${repo}/issues/${epicNo}/sub_issues?per_page=100`).map((i) => i.number),
    );
    for (const s of e.stories) {
      const story = storyIssues[s.key];
      if (already.has(story.number)) continue;
      tolerate422(() =>
        gh(`repos/${repo}/issues/${epicNo}/sub_issues`, {
          method: 'POST',
          body: { sub_issue_id: story.id },
        }),
      );
      linked++;
    }
  }
  console.log(`Sub-issues linked: ${linked} new.`);
}

// ---------- 4. Project board ----------
if (WITH_PROJECT && !DRY) syncProject();
else if (WITH_PROJECT) console.log(`Would sync project "${PROJECT_TITLE}" (Board + Table views).`);

function syncProject() {
  const STATUS_OPTION = { 'To Do': 'Todo', 'In Progress': 'In Progress', Done: 'Done' };
  const ownerData = graphql(
    `
      query ($login: String!) {
        user(login: $login) {
          id
          projectsV2(first: 50) {
            nodes {
              id
              number
              title
              url
            }
          }
        }
      }
    `,
    { login: owner },
  ).user;
  let project = ownerData.projectsV2.nodes.find((p) => p.title === PROJECT_TITLE);
  if (!project) {
    project = graphql(
      `
        mutation ($owner: ID!, $title: String!) {
          createProjectV2(input: { ownerId: $owner, title: $title }) {
            projectV2 {
              id
              number
              title
              url
            }
          }
        }
      `,
      { owner: ownerData.id, title: PROJECT_TITLE },
    ).createProjectV2.projectV2;
    console.log(`Created project ${project.url}`);
  }
  const repoId = graphql(
    `
      query ($o: String!, $n: String!) {
        repository(owner: $o, name: $n) {
          id
        }
      }
    `,
    { o: owner, n: repo.split('/')[1] },
  ).repository.id;
  tolerateGraphql(() =>
    graphql(
      `
        mutation ($p: ID!, $r: ID!) {
          linkProjectV2ToRepository(input: { projectId: $p, repositoryId: $r }) {
            repository {
              id
            }
          }
        }
      `,
      { p: project.id, r: repoId },
    ),
  );
  graphql(
    `
      mutation ($p: ID!, $d: String!, $r: String!) {
        updateProjectV2(input: { projectId: $p, shortDescription: $d, readme: $r }) {
          projectV2 {
            id
          }
        }
      }
    `,
    {
      p: project.id,
      d: 'Campus parking permit allocation MVP: epics E1–E9 and their user stories.',
      r: `Backlog for ${repo}, synced from \`docs/backlog\` by \`npm run backlog:github -- --project\`.\n\nEpics and stories are issues; each story is a sub-issue of its epic and lists its tasks as a checklist. Edit the Markdown backlog, then re-run the sync.`,
    },
  );

  // Fields: built-in Status, plus Story Points (number), Type and Epic (single select).
  const fieldsQuery = `query($p: ID!) { node(id: $p) { ... on ProjectV2 {
      fields(first: 50) { nodes {
        ... on ProjectV2Field { id name dataType }
        ... on ProjectV2SingleSelectField { id name dataType options { id name } } } }
      views(first: 20) { nodes { id name layout } } } } }`;
  let meta = graphql(fieldsQuery, { p: project.id }).node;
  const field = (name) => meta.fields.nodes.find((f) => f.name === name);
  const ensureField = (name, dataType, options) => {
    if (field(name)) return;
    graphql(
      `
        mutation (
          $p: ID!
          $n: String!
          $t: ProjectV2CustomFieldType!
          $o: [ProjectV2SingleSelectFieldOptionInput!]
        ) {
          createProjectV2Field(
            input: { projectId: $p, name: $n, dataType: $t, singleSelectOptions: $o }
          ) {
            projectV2Field {
              ... on ProjectV2Field {
                id
              }
            }
          }
        }
      `,
      { p: project.id, n: name, t: dataType, o: options ?? null },
    );
  };
  ensureField('Story Points', 'NUMBER');
  ensureField('Type', 'SINGLE_SELECT', [
    { name: 'Epic', color: 'PURPLE', description: 'Backlog epic' },
    { name: 'Story', color: 'GREEN', description: 'User story' },
  ]);
  ensureField(
    'Epic',
    'SINGLE_SELECT',
    epics.map((e) => ({ name: e.heading, color: 'GRAY', description: e.feature.name })),
  );
  meta = graphql(fieldsQuery, { p: project.id }).node;
  const option = (fieldName, name) => {
    const f = field(fieldName);
    const o = f?.options?.find((x) => x.name === name);
    if (!o) throw new Error(`Project field "${fieldName}" has no option "${name}".`);
    return { fieldId: f.id, value: { singleSelectOptionId: o.id } };
  };

  const setField = (itemId, { fieldId, value }) =>
    graphql(
      `
        mutation ($p: ID!, $i: ID!, $f: ID!, $v: ProjectV2FieldValue!) {
          updateProjectV2ItemFieldValue(
            input: { projectId: $p, itemId: $i, fieldId: $f, value: $v }
          ) {
            projectV2Item {
              id
            }
          }
        }
      `,
      { p: project.id, i: itemId, f: fieldId, v: value },
    );

  let added = 0;
  const addItem = (issue, { type, status, points, epicHeading }) => {
    const itemId = graphql(
      `
        mutation ($p: ID!, $c: ID!) {
          addProjectV2ItemById(input: { projectId: $p, contentId: $c }) {
            item {
              id
            }
          }
        }
      `,
      { p: project.id, c: issue.node_id },
    ).addProjectV2ItemById.item.id;
    setField(itemId, option('Status', STATUS_OPTION[status]));
    setField(itemId, option('Type', type));
    setField(itemId, option('Epic', epicHeading));
    if (points != null)
      setField(itemId, { fieldId: field('Story Points').id, value: { number: points } });
    added++;
  };
  for (const e of epics) {
    addItem(epicIssues[e.key], {
      type: 'Epic',
      status: e.status,
      points: e.points,
      epicHeading: e.heading,
    });
    for (const s of e.stories)
      addItem(storyIssues[s.key], {
        type: 'Story',
        status: s.status,
        points: s.points,
        epicHeading: e.heading,
      });
  }
  console.log(`Project items synced: ${added}.`);

  // Views: a Board (columns = Status) for stories, plus a Table and a Roadmap-free epic table.
  const views = meta.views.nodes;
  const ensureView = (name, layout, filter) => {
    let view = views.find((v) => v.name === name);
    if (!view) {
      const existingDefault = views.find((v) => /^View \d+$/.test(v.name));
      if (existingDefault && layout === 'TABLE_LAYOUT') {
        view = existingDefault;
        views.splice(views.indexOf(existingDefault), 1);
      } else {
        view = graphql(
          `
            mutation ($p: ID!, $n: String!, $l: ProjectV2ViewLayout!) {
              createProjectV2View(input: { projectId: $p, name: $n, layout: $l }) {
                projectV2View {
                  id
                  name
                  layout
                }
              }
            }
          `,
          { p: project.id, n: name, l: layout },
        ).createProjectV2View.projectV2View;
      }
    }
    graphql(
      `
        mutation ($v: ID!, $n: String!, $l: ProjectV2ViewLayout!, $f: String) {
          updateProjectV2View(input: { viewId: $v, name: $n, layout: $l, filter: $f }) {
            projectV2View {
              id
            }
          }
        }
      `,
      { v: view.id, n: name, l: layout, f: filter },
    );
  };
  ensureView('Backlog', 'TABLE_LAYOUT', '');
  ensureView('Board', 'BOARD_LAYOUT', 'type:Story');
  ensureView('Epics', 'TABLE_LAYOUT', 'type:Epic');
  console.log(`Project: ${project.url}`);
}

function tolerateGraphql(fn) {
  try {
    return fn();
  } catch (err) {
    if (/already|exists|linked/i.test(String(err.message))) return null;
    throw err;
  }
}

const count = (t) => (t === 'epic' ? epics.length : epics.flatMap((e) => e.stories).length);
console.log(
  `${DRY ? 'Dry run: ' : ''}${count('epic')} epics, ${count('story')} stories in ${repo}.` +
    (WITH_PROJECT ? '' : ' Board: re-run with --project after `gh auth refresh -s project`.'),
);
