/**
 * Checks for synthetic datasets: keys, references, enums, ranges, and "this edge case is
 * present". Each check returns { name, ok, detail } so a script can print a report and exit
 * non-zero on failure.
 */

export function unique(rows, key, name = `${key} is unique`) {
  const seen = new Set();
  const dups = new Set();
  for (const r of rows) (seen.has(r[key]) ? dups : seen).add(r[key]);
  return {
    name,
    ok: dups.size === 0,
    detail: dups.size ? `duplicates: ${[...dups].slice(0, 5).join(', ')}` : `${seen.size} values`,
  };
}

/** Every child[fk] exists in parent[pk] (blank values allowed when optional). */
export function references(child, fk, parent, pk, { optional = false, name } = {}) {
  const keys = new Set(parent.map((p) => p[pk]));
  const missing = child.filter(
    (c) => !(optional && (c[fk] === '' || c[fk] == null)) && !keys.has(c[fk]),
  );
  return {
    name: name ?? `${fk} references ${pk}`,
    ok: missing.length === 0,
    detail: missing.length
      ? `${missing.length} orphan(s), e.g. ${missing[0][fk]}`
      : `${child.length} rows`,
  };
}

export function oneOf(rows, key, allowed, name = `${key} ∈ {${allowed.join(', ')}}`) {
  const bad = rows.filter((r) => !allowed.includes(r[key]));
  return {
    name,
    ok: bad.length === 0,
    detail: bad.length ? `${bad.length} bad, e.g. "${bad[0][key]}"` : '',
  };
}

export function inRange(rows, key, min, max, name = `${key} in [${min}, ${max}]`) {
  const bad = rows.filter((r) => !(Number(r[key]) >= min && Number(r[key]) <= max));
  return {
    name,
    ok: bad.length === 0,
    detail: bad.length ? `${bad.length} out of range, e.g. ${bad[0][key]}` : '',
  };
}

/** A required scenario is present at least `min` times (edge cases must not vanish when seeds change). */
export function covers(name, count, min = 1) {
  return { name, ok: count >= min, detail: `${count} row(s)` };
}

/** Print a report; returns the number of failed checks. */
export function report(title, checks, log = console.log) {
  log(title);
  for (const c of checks)
    log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? `  (${c.detail})` : ''}`);
  const failed = checks.filter((c) => !c.ok).length;
  log(failed ? `${failed} check(s) failed.` : `All ${checks.length} checks passed.`);
  return failed;
}
