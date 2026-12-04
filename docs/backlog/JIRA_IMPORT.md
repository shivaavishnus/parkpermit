# Import the backlog into Jira

[Backlog](README.md)

[`jira-import.csv`](jira-import.csv) holds the whole backlog as 120 issues:

| Issue type | Count | Notes |
| --- | ---: | --- |
| Epic | 9 | E1–E9. Description lists the stories and points. |
| Story | 27 | Story statement, acceptance criteria, UAT cases, story points (92 in total). |
| Subtask | 84 | One per task file (`E1-S1-T1` …). |

Hierarchy comes from `Issue Id` / `Parent Id`: subtask → story → epic. Jira has no level above
Epic by default, so the four backlog features become labels.

## Columns

| CSV column | Map to Jira field | Values |
| --- | --- | --- |
| Issue Id | Issue Id | 1–114, used only to link rows during import |
| Parent Id | Parent Id | Issue Id of the epic (for stories) or story (for subtasks) |
| Issue Type | Issue Type | `Epic`, `Story`, `Subtask` |
| Summary | Summary | Keeps the backlog ID, e.g. `E3-S3 · Allocate general bays by rank and shift` |
| Description | Description | Jira wiki markup (`h3.`, `*`, bullets) |
| Story Points | Story Points (or Story point estimate) | Fibonacci, stories only |
| Epic Name | Epic Name | Epics only. Map it only if your project still has this field. Otherwise choose *Don't map*. |
| Status | Status | `To Do`, `In Progress`, `Done` |
| Labels (×7) | Labels | `parkpermit`, `feature-<name>`, `E<n>`, `uat-<n>` / `uat-all` |

## Steps (Jira Cloud)

1. Create a **Scrum** project, or use an existing one, so that Story Points exist.
2. Go to **Settings ⚙ → System → External System Import → CSV**. This needs Jira admin rights;
   it is the importer that supports `Issue Id` / `Parent Id` linking.
3. Upload `jira-import.csv`. Keep the defaults: comma delimiter, UTF-8.
4. Select the project. Map the columns as in the table above. Map every **Labels** column to
   *Labels*.
5. Tick **Map field value** for *Issue Type* and *Status*, so you can match values to your site:
   - `Subtask` → your sub-task type (`Subtask` or `Sub-task`);
   - `In Progress` / `Done` → your workflow's statuses. If you would rather start everything as
     *To Do*, choose *Don't map* for Status.
6. Run **Validate**, then **Begin import**. Keep the importer's log; it lists the created keys.

Check after import: 9 epics, 27 stories with 92 story points in total, and every story showing its
epic as parent.

## Status in the file

Checked against `main` and the open PRs on 2026-12-04. Stories: 21 Done, 6 In Progress, 0 To Do. Code complete in an open PR counts as In Progress until it merges.

| Story | Status | Why |
| --- | --- | --- |
| E1-S1 … E5-S2, E6-S2, E6-S3, E8-S1, E9-S1 | Done | Built, tested and merged; CI green |
| E9-S2 Deploy main to the cloud | Done | Live on Azure App Service (deploy and live smoke test green, release v0.2.0); AWS deploys paused because an organisation IP allowlist blocks `/api/*` on CloudFront |
| E6-S1 Preview a move | In Progress | T3 (automated 500 ms responsiveness check) not done |
| E7-S1 Approve a lot, E7-S2 Finalize and export, E7-S3 Audit term changes | In Progress | Complete in PR #47; waiting for review and merge |
| E8-S2 Automate UAT | In Progress | `npm run uat` runs in CI; T3 (documented acceptance run, `docs/VERIFICATION.md`) is in PR #47 |
| E8-S3 Load two terms of history | In Progress | Dataset in PR #46, database storage in PR #47; T4 (load into production) after both merge |

## Regenerate

The CSV is generated from the Markdown backlog. After editing stories or tasks, or when status
changes, update the `STATUS` map in `scripts/lib/backlog.js` and run:

```bash
npm run backlog:jira
```

Import a regenerated file only into an empty project. A second import creates duplicates rather
than updating issues that already exist.
