---
name: synthetic-data-kit
description: Design, generate and validate realistic synthetic datasets for any project — schema-first planning, seeded deterministic generators, consistent multi-file datasets (people, entities, events, time series), deliberate edge cases and known data issues, test-scenario coverage, referential-integrity checks, a real-data guard manifest and generator tests. Ships a small dependency-free Node library (lib/) that can be copied into any repo. Use when a project needs test, demo or seed data, fixtures for acceptance tests, or must avoid real personal data.
---

# Synthetic data kit

A reusable method and toolkit for synthetic data that is **realistic, deterministic, internally
consistent, privacy-safe and provably covers the cases tests need**. Project-agnostic: copy this
whole folder into another repo's `.claude/skills/` and import from `lib/`.

## When to use / not to use

- Use for test fixtures, demo data, seed data, load-test data, acceptance (UAT) scenarios, and
  any time real data would be convenient but must not be used.
- Never derive rows from real people or real records, not even "anonymised" exports: refuse and
  generate an equivalent shape instead. Synthetic data must not reproduce a real individual.

## The library (`lib/`, Node ≥ 18, ESM, no dependencies)

| Module         | Exports                                                                                                         | Use                                                                                                             |
| -------------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `rng.js`       | `createRng(seed)` → `next, int, chance, pick, weighted, normal, shuffle, sample, fork(label)`; `seedFrom(text)` | All randomness. `fork('orders')` gives an independent stream so adding draws in one area doesn't change another |
| `time.js`      | `hhmm`, `minutesOf`, `roundTo`, `weekdays`, `addDays`, `inSpan`                                                 | Shifts, opening hours, calendars, hourly series (handles spans across midnight)                                 |
| `csv.js`       | `toCsv(rows, headers?)`, `parseCsv(text)`                                                                       | Write and read RFC 4180 CSV (quotes, commas, newlines)                                                          |
| `integrity.js` | `unique`, `references`, `oneOf`, `inRange`, `covers`, `report`                                                  | Validation checks returning `{ name, ok, detail }`; `report` prints and returns failures                        |
| `manifest.js`  | `recordFiles(root, paths)`, `checkFolder(root, { skip })`                                                       | SHA-256 manifest of generated files; CI fails on unknown or hand-edited files (real-data guard)                 |
| `names.js`     | `personName(rng)`, `exampleEmail(rng)`                                                                          | Invented-syllable names; emails only on reserved domains (`example.test`)                                       |

`templates/generator.example.js` is a complete small generator (customers → orders → daily
counts) showing the patterns below; copy it as a starting point.

## Method

### 1. Plan the schema before writing code

Write a short data dictionary (a doc, not in the data folder): every file, every column, its type,
allowed values, keys, and which columns reference which. Then list:

- **Scenarios to cover**: each acceptance or test case that needs specific rows ("a lot with fewer
  applicants than spaces", "an order refunded twice").
- **Known data issues** the real system has (free-text instead of times, duplicates, stale
  records, counts that include things they shouldn't). Inject them on purpose and label them;
  clean synthetic data hides the bugs real data would expose.
- **Privacy rules**: which attributes are sensitive, and which are never generated at all (for
  example medical details, real contact data).

### 2. Generate in layers, from causes to effects

1. **Reference data** (places, products, rules) as fixed tables.
2. **Entities** (people, accounts) from distributions: `weighted` categories,
   `normal(mean, sd, min, max)` for measures, rounded to realistic steps (`roundTo(t, 15)`).
3. **Decisions** by running the project's real business logic on the entities where possible
   (allocation, pricing, eligibility), so derived data obeys the same rules as production.
4. **Events and time series** from those decisions (usage, visits, hourly counts), with noise.
5. **Edge cases and known issues** last, by mutating a few rows deterministically. Use a dedicated
   `fork('issues')` stream, so adding an edge case doesn't reshuffle everything else.

Keep each concern on its own `fork`. Never call `Math.random`, `Date.now()` or `new Date()`
without a fixed value.

### 3. Keep it consistent across files and periods

- Stable IDs across files and periods (the same person keeps an ID across terms or years).
- Every foreign key resolves; the same fact never disagrees between files, unless that
  disagreement is a labelled known issue.
- Multi-period data evolves plausibly: most entities return, some leave, some are new, and some
  attributes drift a little.

### 4. Validate, don't eyeball

A validation script per dataset (see `integrity.js`):
`unique` keys, `references` for every foreign key, `oneOf` for enums, `inRange` for numbers,
business-rule checks, `covers(...)` for each scenario and known issue, and, where the project has
an importer, "the dataset loads into the real app with no blocking errors". Exit non-zero on failure
and run it in CI.

### 5. Make it reproducible and guarded

- One command regenerates everything (`npm run gen:data` or similar); output is byte-identical
  for the same seed. Commit the generated files so tests and reviews see exactly what is used.
- `recordFiles` after writing; `checkFolder` in CI as the real-data guard.
- Tests: same seed → identical output; a different seed changes it; the committed files equal a
  fresh generation (stale-data check); no forbidden fields or real-looking contact data.
- Changing the generator must not silently change acceptance fixtures: keep fixtures on their
  own seed or stream, and treat any change to expected results as a reviewed decision.

### 6. Document

The data dictionary lists files, columns, keys, distributions, injected issues (where and why) and
the command to regenerate. Note any column whose meaning is surprising (for example "counts include
visitors").

## Quick start in a new project

```bash
cp -R .claude/skills/synthetic-data-kit <other-repo>/.claude/skills/
cp .claude/skills/synthetic-data-kit/templates/generator.example.js <other-repo>/data/generator/generate.js
node <other-repo>/data/generator/generate.js      # writes data/ + MANIFEST.json, prints the coverage report
```

Then adjust the import paths, schema, distributions, scenarios and checks to the domain.

## Checklist before handing over a dataset

- [ ] Data dictionary written; scenarios and known issues listed.
- [ ] Seeded, deterministic, one command to regenerate; files committed with a manifest.
- [ ] Validation script passes: keys, references, enums, ranges, rules, scenario and issue coverage.
- [ ] Loads into the real app or importer without blocking errors.
- [ ] Tests for determinism, staleness and forbidden fields run in CI.
- [ ] No real people, contact data or sensitive attributes; reserved domains only.
