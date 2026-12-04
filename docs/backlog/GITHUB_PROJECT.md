# Backlog on GitHub

[Backlog](README.md)

The Markdown backlog is mirrored to GitHub by `scripts/sync-github-backlog.js`:

| Backlog | GitHub |
| --- | --- |
| Epic (E1–E9) | Issue labelled `epic`; its stories are linked as **sub-issues** |
| Story (E1-S1 …) | Issue labelled `story`, with acceptance criteria, points, UAT and the epic link |
| Task (E1-S1-T1 …) | Checklist item in the story (ticked when done) |
| Feature | Label `feature-<name>` |
| UAT case | Labels `uat-1` … `uat-7`, `uat-all` |
| Status | Done → issue closed; In Progress / To Do → open. On the board, the Status field |

The **ParkPermit MVP** project (GitHub Projects) has these views:

- **Board**: stories in Todo / In Progress / Done columns
- **Backlog**: table of every epic and story with Type, Epic and Story Points fields
- **Epics**: table of the nine epics

## Run it

```bash
npm run backlog:github -- --dry-run     # show what would change
npm run backlog:github                  # issues, labels, sub-issues
gh auth refresh -s project              # once: let gh manage Projects
npm run backlog:github -- --project     # also create/update the project board
```

The sync matches issues by the backlog ID at the start of the title (`E3-S3 · …`) and updates
them in place, so re-running it is safe and changes nothing when the backlog has not changed.
Edit the Markdown backlog and the `STATUS` map in `scripts/lib/backlog.js`, not the issues:
the next sync overwrites the issue title, body, labels and open/closed state.
