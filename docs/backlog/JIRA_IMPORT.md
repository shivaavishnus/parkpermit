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

Checked on 2026-12-04. Stories: 34 Done, 1 In Progress. Done means built, verified and its PR's checks green.

| Story | Status | Why |
| --- | --- | --- |
| E1–E6, E8-S1, E8-S2, E9 | Done | Merged to `main` (E6-S1-T3, the 500 ms preview check, is in PR #60) |
| E7-S1, E7-S2, E7-S3 | Done | Verified; reach `main` through PR #50 |
| E10-S1 … E10-S8 | Done | Verified in PR #60, including a 12-step end-to-end run |
| E8-S3 Load two terms of history | In Progress | T4, loading the history into the production database, waits for the admin |

## Regenerate

The CSV is generated from the Markdown backlog. After editing stories or tasks, or when status
changes, update the `STATUS` map in `scripts/lib/backlog.js` and run:

```bash
npm run backlog:jira
```

Import a regenerated file only into an empty project. A second import creates duplicates rather
than updating issues that already exist.
