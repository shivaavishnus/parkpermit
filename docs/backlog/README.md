# ParkPermit backlog

This backlog follows the [ParkPermit PRD](../PRD.md#7-epics-user-stories-and-acceptance-criteria).
The feature groupings and task breakdown make the existing PRD stories easier to navigate.
Task files describe implementation and verification work. Existing code may already cover some tasks.

```text
features/<feature>/epics/<epic>/stories/<story>/tasks/<task>.md
```

| Feature | PRD epics | Stories | Story points |
| --- | --- | ---: | ---: |
| [Term setup](features/01-term-setup/README.md) | E1, E2 | 5 | 16 |
| [Allocation and review](features/02-allocation-and-review/README.md) | E3, E4 | 9 | 34 |
| [Decisions and finalization](features/03-decisions-and-finalization/README.md) | E5, E6, E7 | 8 | 25 |
| [Quality and delivery](features/04-quality-and-delivery/README.md) | E8, E9 | 5 | 17 |
| [History and continuity](features/05-history-and-continuity/README.md) | E10 | 8 | 31 |
| **Total** | **10** | **35** | **123** |

To load this backlog into Jira, import [`jira-import.csv`](jira-import.csv). See [JIRA_IMPORT.md](JIRA_IMPORT.md); regenerate it with `npm run backlog:jira`.
To mirror it to GitHub issues and the project board, see [GITHUB_PROJECT.md](GITHUB_PROJECT.md) (`npm run backlog:github`).
