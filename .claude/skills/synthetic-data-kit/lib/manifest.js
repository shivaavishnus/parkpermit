/**
 * Real-data guard: a manifest of SHA-256 hashes for every file the generator wrote. CI fails if a
 * data folder holds a file the generator did not produce, or one edited after generation.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const hash = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const key = (root, path) => relative(root, path).split(sep).join('/');

/** Add or refresh entries for `paths` (absolute) in `<root>/MANIFEST.json`. */
export function recordFiles(root, paths, manifestName = 'MANIFEST.json') {
  const file = join(root, manifestName);
  const manifest = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { files: {} };
  for (const p of paths) manifest.files[key(root, p)] = hash(p);
  manifest.files = Object.fromEntries(
    Object.entries(manifest.files).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
}

/** Compare a folder to its manifest. `skip` names directories/files to ignore (e.g. the generator). */
export function checkFolder(root, { skip = [], manifestName = 'MANIFEST.json' } = {}) {
  const file = join(root, manifestName);
  if (!existsSync(file)) return [`${manifestName} is missing`];
  const { files = {} } = JSON.parse(readFileSync(file, 'utf8'));
  const ignore = new Set([manifestName, '.DS_Store', '.gitkeep', ...skip]);
  const problems = [];
  const walk = (dir) =>
    readdirSync(dir).flatMap((n) =>
      ignore.has(n)
        ? []
        : statSync(join(dir, n)).isDirectory()
          ? walk(join(dir, n))
          : [join(dir, n)],
    );
  for (const p of walk(root)) {
    const k = key(root, p);
    if (!files[k]) problems.push(`not produced by the generator: ${k}`);
    else if (files[k] !== hash(p)) problems.push(`edited after generation: ${k}`);
  }
  for (const k of Object.keys(files))
    if (!existsSync(join(root, k))) problems.push(`in manifest but missing: ${k}`);
  return problems;
}
