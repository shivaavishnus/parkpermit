#!/usr/bin/env node
/**
 * Generate release notes from git history (Conventional Commits).
 *
 *   npm run release-notes                          # since the last v* tag, next version, stdout
 *   npm run release-notes -- --preview --from origin/main   # branch preview ("Unreleased")
 *   npm run release-notes -- --out notes.md --json-out release.json --deployment "Production · https://…"
 *
 * Options: --from <ref> (default: latest v* tag, else full history) · --to <ref> (HEAD)
 *          --preview · --version vX.Y.Z (override) · --out <file> · --json-out <file>
 *          --deployment <text> · --date YYYY-MM-DD
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { nextVersion, parseCommit, renderNotes } from './lib/release-notes.js';

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? fallback : argv[i + 1];
};
const flag = (name) => argv.includes(`--${name}`);
const git = (...args) =>
  execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

function latestTag() {
  try {
    return git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*', opt('to', 'HEAD'));
  } catch {
    return null;
  }
}

function repoUrl() {
  if (process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY) {
    return `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}`;
  }
  try {
    return git('remote', 'get-url', 'origin')
      .replace(/^git@github\.com:/, 'https://github.com/')
      .replace(/\.git$/, '');
  } catch {
    return '';
  }
}

const to = opt('to', 'HEAD');
const from = opt('from') ?? latestTag();
const range = from ? `${from}..${to}` : to;
const raw = git('log', '--no-merges', '--format=%H%x1f%s%x1f%b%x1e', range);
const commits = raw
  .split('\x1e')
  .map((r) => r.trim())
  .filter(Boolean)
  .map((r) => {
    const [sha, subject, body] = r.split('\x1f');
    return parseCommit({ sha, subject, body });
  });

const preview = flag('preview');
const lastTag = latestTag();
const version = opt('version') ?? nextVersion(lastTag, commits);
const date = opt('date', new Date().toISOString().slice(0, 10));
const notes = renderNotes({
  title: preview ? `Unreleased changes (next: ${version})` : version,
  date,
  commits,
  repoUrl: repoUrl(),
  previousTag: preview ? null : (from ?? lastTag),
  compareTo: version,
  deployment: opt('deployment'),
});

const out = opt('out');
if (out) writeFileSync(out, notes);
else process.stdout.write(notes);

const jsonOut = opt('json-out');
if (jsonOut) {
  writeFileSync(
    jsonOut,
    JSON.stringify(
      { version, previousTag: from ?? lastTag, from, to, commits: commits.length },
      null,
      2,
    ),
  );
}
