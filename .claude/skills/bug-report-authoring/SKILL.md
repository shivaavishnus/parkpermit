---
name: bug-report-authoring
description: Turn a test failure, screenshot, log or error into a clean, ready-to-file Jira bug: title, steps to reproduce, expected vs actual, environment, severity/priority and attachments.
---

# Bug Report Authoring

Turns raw failure evidence into a Jira bug ticket that a developer can reproduce without asking follow-up questions.

**Scope:** this skill writes the ticket. It does not dig into the root cause. That is what `defect-analysis` is for. If root-cause notes from `defect-analysis` are already in the conversation, put them in a short **Notes / Suspected cause** section and label them as a hypothesis, not a finding.

## When to use

- The user shares a failed test case (TestRail, automation output, manual run), a screenshot, a log, a stack trace, an error message, or describes something broken, and wants a bug raised.
- Phrases like: "raise a bug", "log this in Jira", "write up this defect", "create a ticket for this failure".

## Inputs to gather

Get these from what the user provided first. **Ask only for what you can't find and that the ticket can't do without** (normally the environment or build, and the steps if no test case was given). Ask in one short message, not one question at a time.

| Field            | Where it usually comes from                                                               |
| ---------------- | ----------------------------------------------------------------------------------------- |
| Module / feature | Test case title or section, URL path, screen title in the screenshot                      |
| Environment      | QA / staging / prod, the URL host, build or version number, browser + version, OS, device |
| Test data        | User/role used, record IDs, input values (mask anything sensitive)                        |
| Steps            | The test case steps, or the user's description, or what the screenshot and log imply      |
| Expected         | The test case's expected result, acceptance criteria, or spec                             |
| Actual           | The screenshot, error text, log lines, or observed behaviour                              |
| Frequency        | Always / intermittent (x of y tries) / once                                               |
| Linked items     | TestRail case/run ID, story or epic key, related bugs                                     |

## Reading the evidence

- **Screenshots:** read every visible error text, toast, field value, URL, timestamp and breadcrumb. Quote error messages exactly.
- **Logs / stack traces:** pull out the first meaningful error line, the exception type, the endpoint and HTTP status, a correlation/request ID and the timestamp. Keep the excerpt short (about 5–15 lines). Attach the full log rather than pasting it.
- **Test failures:** pull the test case ID, the step number where it failed, and that step's expected result.
- Never invent steps, versions or data. If something is unknown, write `TBD – <what's needed>` so it's visible.

## Writing rules

1. **Title:** `[Module] <What breaks> when <trigger/condition>`. Specific, under ~100 characters, no "issue with" or "not working".
   - Good: `[Data Hub] Export to CSV returns 500 when filter includes a date range`
   - Bad: `Data Hub export not working`
2. **Steps to reproduce:** numbered, one action per step, starting from a known state (logged in as X, on page Y). Include the exact data entered. The last step is the one that triggers the failure.
3. **Expected vs actual:** separate, plain, factual. Actual quotes the exact error text. No blame, no guessing.
4. **Severity** (impact on the system). Pick one and give a one-line reason:
   - **Critical (blocker):** crash, data loss or corruption, security hole, a core flow fully blocked with no workaround, or a blocked test run.
   - **Major:** a key feature fails or gives wrong results, and the workaround is painful or there isn't one.
   - **Minor:** a feature partly fails, and an easy workaround exists.
   - **Trivial:** cosmetic issues, typos, alignment, and anything with no functional impact.
     **Priority** (how urgently to fix) is separate. Suggest one, but note that it's normally the triager's call. If the team's Jira uses different labels (e.g. Highest/High/Medium/Low, or S1–S4), map to those.
5. **One bug per ticket.** If the evidence shows two separate defects, draft two tickets and say so.
6. **Duplicates:** if a Jira connector is available, search for open bugs with the same error text or module before drafting, and list any likely duplicates for the user to check.
7. Mask passwords, tokens, personal data and customer identifiers in steps, logs and screenshots notes.

## Output template

Produce the ticket in this exact structure (Jira-friendly Markdown or wiki markup, whichever the user's Jira uses):

```
Summary: [Module] <what breaks> when <condition>

Issue type: Bug
Severity: <Critical/Major/Minor/Trivial> (<one-line reason>)
Priority (suggested): <…>
Component/Module: <…>
Affects version/Build: <…>
Environment: <env name + URL>, <browser + version>, <OS/device>
Test data / User role: <…>
Frequency: <Always / x of y / Once>
Linked: <TestRail case/run ID>, <story key>

Preconditions:
- <state needed before step 1>

Steps to reproduce:
1. …
2. …
3. …

Expected result:
<…>

Actual result:
<…> (exact error: "…")

Evidence / Attachments:
- screenshot_<short-desc>.png – <what it shows>
- <log file> – relevant excerpt below
{code}
<5–15 key log lines, with timestamp and request ID>
{code}

Workaround: <if any, else "None known">

Notes / Suspected cause (optional, hypothesis only):
<only if provided, e.g. from defect-analysis>
```

## Attachments

- List every file the user gave you, with a clear suggested file name and a one-line caption.
- Suggest what's missing and would help: a screen recording for UI flows, HAR/network capture for API errors, console log for front-end errors.

## Delivering

- By default, present the finished ticket in the chat, ready to paste.
- If a Jira connector is connected and the user asks to file it, show the final fields and get a clear yes before creating the issue. Then upload the attachments and link the TestRail case/story, and give back the issue key.
- End with any `TBD` fields the user still needs to fill in.

## Quality check before handing over

- Could a developer who has never seen this feature reproduce it from the steps alone?
- Are expected and actual both concrete and different from each other?
- Is the severity justified by impact, not by frustration?
- Is anything invented? Anything sensitive left unmasked?
