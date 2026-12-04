/**
 * Release notes from Conventional Commits (pure functions; git access is in
 * scripts/release-notes.js). Used by CI on every push: a preview on branches, a published
 * GitHub Release on main after a successful deploy.
 */

/** Section per commit type, in display order. */
export const SECTIONS = [
  { title: 'Features', types: ['feat'] },
  { title: 'Bug fixes', types: ['fix'] },
  { title: 'Performance', types: ['perf'] },
  { title: 'Refactoring', types: ['refactor'] },
  { title: 'Documentation', types: ['docs'] },
  { title: 'Tests', types: ['test'] },
  { title: 'CI and deployment', types: ['ci', 'build'] },
  { title: 'Maintenance', types: ['chore', 'style'] },
  { title: 'Reverts', types: ['revert'] },
  { title: 'Other changes', types: ['other'] },
];

const HEADER = /^(\w+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;
const PR_SUFFIX = /\s*\(#(\d+)\)\s*$/;
const STORY = /\bE\d+-S\d+\b/g;

/**
 * @param {{ sha: string, subject: string, body?: string }} commit
 * @returns {{ sha: string, type: string, scope: string|null, description: string,
 *             pr: string|null, breaking: boolean, stories: string[] }}
 */
export function parseCommit({ sha, subject, body = '' }) {
  const pr = subject.match(PR_SUFFIX)?.[1] ?? null;
  const clean = subject.replace(PR_SUFFIX, '').trim();
  const m = clean.match(HEADER);
  const known = SECTIONS.some((s) => s.types.includes(m?.[1]?.toLowerCase()));
  const type = m && known ? m[1].toLowerCase() : 'other';
  return {
    sha,
    type,
    scope: m && known ? (m[2] ?? null) : null,
    description: m && known ? m[4] : clean,
    pr,
    breaking: Boolean(m?.[3]) || /^BREAKING[ -]CHANGE:/m.test(body),
    stories: [...new Set(`${subject}\n${body}`.match(STORY) ?? [])].sort(),
  };
}

/** Parse "v1.2.3" → [1, 2, 3]; anything else → null. */
export function parseVersion(tag) {
  const m = String(tag ?? '').match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  return m ? m.slice(1).map(Number) : null;
}

/**
 * Next semantic version. Before 1.0.0 a breaking change or a feature bumps the minor version;
 * from 1.0.0 a breaking change bumps major, a feature minor, anything else patch.
 * @returns {string} e.g. "v0.2.0"
 */
export function nextVersion(lastTag, commits) {
  const current = parseVersion(lastTag);
  if (!current) return 'v0.1.0';
  const [major, minor, patch] = current;
  const breaking = commits.some((c) => c.breaking);
  const feature = commits.some((c) => c.type === 'feat');
  if (major === 0) {
    return breaking || feature ? `v0.${minor + 1}.0` : `v0.${minor}.${patch + 1}`;
  }
  if (breaking) return `v${major + 1}.0.0`;
  if (feature) return `v${major}.${minor + 1}.0`;
  return `v${major}.${minor}.${patch + 1}`;
}

function line(c, repoUrl) {
  const scope = c.scope ? `**${c.scope}:** ` : '';
  const pr = c.pr ? ` ([#${c.pr}](${repoUrl}/pull/${c.pr}))` : '';
  const sha = c.pr
    ? ''
    : ` (${repoUrl ? `[${c.sha.slice(0, 7)}](${repoUrl}/commit/${c.sha})` : c.sha.slice(0, 7)})`;
  const stories = c.stories.length ? ` · ${c.stories.join(', ')}` : '';
  return `- ${scope}${c.description}${pr}${sha}${stories}`;
}

/**
 * Render Markdown release notes.
 * @param {{ title: string, date: string, commits: ReturnType<typeof parseCommit>[],
 *           repoUrl?: string, previousTag?: string|null, compareTo?: string,
 *           deployment?: string }} input
 */
export function renderNotes({
  title,
  date,
  commits,
  repoUrl = '',
  previousTag,
  compareTo,
  deployment,
}) {
  const out = [`## ${title} — ${date}`, ''];
  if (deployment) out.push(`**Deployment:** ${deployment}`, '');
  if (commits.length === 0) {
    out.push('No changes since the last release.');
    return out.join('\n') + '\n';
  }

  const counts = SECTIONS.map((s) => [
    s.title,
    commits.filter((c) => s.types.includes(c.type)).length,
  ])
    .filter(([, n]) => n > 0)
    .map(([t, n]) => `${n} ${t.toLowerCase()}`);
  out.push(`${commits.length} change${commits.length === 1 ? '' : 's'}: ${counts.join(', ')}.`, '');

  const breaking = commits.filter((c) => c.breaking);
  if (breaking.length) {
    out.push('### ⚠ Breaking changes', '', ...breaking.map((c) => line(c, repoUrl)), '');
  }
  for (const section of SECTIONS) {
    const items = commits.filter((c) => section.types.includes(c.type));
    if (items.length)
      out.push(`### ${section.title}`, '', ...items.map((c) => line(c, repoUrl)), '');
  }

  const stories = [...new Set(commits.flatMap((c) => c.stories))].sort(storyOrder);
  if (stories.length) out.push('### Backlog stories', '', stories.join(', '), '');

  if (repoUrl && previousTag && compareTo) {
    out.push(`**Full changelog:** ${repoUrl}/compare/${previousTag}...${compareTo}`);
  }
  return out.join('\n').trimEnd() + '\n';
}

function storyOrder(a, b) {
  const [ea, sa] = a.match(/\d+/g).map(Number);
  const [eb, sb] = b.match(/\d+/g).map(Number);
  return ea - eb || sa - sb;
}
