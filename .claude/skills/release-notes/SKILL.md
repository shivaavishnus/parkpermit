---
name: release-notes
description: Generate, preview, fix or explain ParkPermit release notes and versions — Conventional Commit parsing, the per-push preview in CI, the GitHub Release published from main after each deploy, semantic version bumps, and editing a published release. Use when asked for release notes, a changelog, "what's in this release", the next version, or when a release came out wrong.
---

# Release notes

Every push gets release notes, produced by `scripts/release-notes.js` (pure logic in
`scripts/lib/release-notes.js`, tested in `scripts/__tests__/release-notes.test.js`):

| Push to    | What happens                                                                                                                                                                                           | Where to read it                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Any branch | CI job **Release notes** writes a preview of everything not yet on `main` ("Unreleased changes (next: vX.Y.Z)")                                                                                        | The run's summary page + artifact `release-notes-preview` |
| `main`     | After CI passes and the AWS deploy succeeds (or is skipped while AWS is not configured), `deploy.yml` tags the commit `vX.Y.Z` and publishes a GitHub Release with the notes and a **Deployment** line | GitHub → Releases                                         |

A failed CI or deploy never publishes a release. Re-running a workflow for an already-tagged
commit does nothing.

## How notes are built

- Commits since the last `v*` tag (`--no-merges`), parsed as Conventional Commits:
  `type(scope)!: description (#PR)`.
- Sections in order: ⚠ Breaking changes, Features (`feat`), Bug fixes (`fix`), Performance,
  Refactoring, Documentation, Tests, CI and deployment (`ci`, `build`), Maintenance
  (`chore`, `style`), Reverts, Other changes (anything not conventional).
- Each line links its PR (squash merges end in `(#123)`) or the commit, and lists backlog story
  IDs (`E9-S2`) found in the subject or body. A **Backlog stories** section collects them.
- **Version:** first release `v0.1.0`. Before 1.0: a feature or breaking change bumps minor,
  else patch. From 1.0: breaking → major, feature → minor, else patch.

## Writing commits that produce good notes

- Use the Conventional Commit PR title for squash merges: `feat(client): …`, `fix(engine): …`.
- Put the story ID in the PR title or body (`E7-S1`) so it shows up under Backlog stories.
- Mark breaking changes with `!` or a `BREAKING CHANGE:` footer (for example a CSV column change).
- Write descriptions for the admin and the team, not for the diff: "block accessible-bay moves
  for non-holders", not "update checks.js".

## Commands

```bash
npm run release-notes -- --preview --from origin/main     # what this branch would add
npm run release-notes                                     # notes for the next release, to stdout
npm run release-notes -- --from v0.2.0 --to v0.3.0 --version v0.3.0   # rebuild a past release
npm run test:scripts                                      # parser and versioning tests
```

## Fixing a published release

- Wording or a missing story: `gh release edit vX.Y.Z --notes-file notes.md` (regenerate with
  `--from <previous tag> --to vX.Y.Z --version vX.Y.Z`, then edit). Never delete and re-create a tag that was
  deployed; the tag marks what is live.
- Wrong version bump (for example a breaking change marked `fix:`): leave the tag, and make the
  next release correct; say so in its notes.

## Guardrails

- Releases are created only by `deploy.yml` on `main`. Do not create `v*` tags by hand.
- Notes must not contain personal data: commit messages and PR titles never include applicant
  names or real records (synthetic data only).
- Changing the format or versioning rules: update `scripts/lib/release-notes.js`, its tests and
  this skill together.
