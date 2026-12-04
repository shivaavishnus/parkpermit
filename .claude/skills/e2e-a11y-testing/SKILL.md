---
name: e2e-a11y-testing
description: End-to-end, accessibility and visual-regression testing for ParkPermit's UI with Playwright and axe-core — the full admin flow (sign in → upload UAT CSVs → run → review lot → resolve decision → move with live checks → undo), keyboard-only runs, WCAG scans and screenshot baselines in light/dark. Use when asked for E2E tests, browser tests, accessibility audits/automation, visual regression, or before merging UI changes.
---

# E2E, accessibility and visual testing

Complements the `write-tests` skill (unit, API, component) and `ui-ux` (manual checklist).
Test cases map to `docs/TEST_PLAN.md` and UAT-1..7.

## Setup (once)

- `npm i -D @playwright/test @axe-core/playwright -w client`, then `npx playwright install chromium`.
- `client/playwright.config.js`: `webServer` starts the API against **mongodb-memory-server** or a
  disposable database, seeds the admin from env, and starts Vite. `baseURL` http://localhost:5173.
  Projects: `chromium-light`, `chromium-dark` (`colorScheme: 'dark'`), and
  `reduced-motion` (`reducedMotion: 'reduce'`).
- Tests live in `client/e2e/*.spec.js`. Test data is only `data/fixtures/uat/*.csv` (synthetic).
  Credentials come from env, never committed.

## Core specs

1. **flow.spec.js:** sign in → create term → upload both UAT CSVs → issues card shows
   varies 5 / same-lot 3 / inactive 2 → Run allocation → Overview shows 96% in a chosen lot,
   5 open decisions, accessibility 4/4 → open Library Lot: early car 13/13 _Near capacity_,
   night 9/13 (UAT-2, UAT-3).
2. **decisions.spec.js:** resolve APP-0033 with _Confirm exclusion_ + note; count drops to 4 (UAT-6).
3. **move.spec.js:** move APP-0030 to Arts Lot. The preview appears in < 500 ms (measure with
   `performance.now()` around the request) and shows Science Lot early 12→11. Moving a non-holder to
   an accessible bay shows the blocking message, with Confirm disabled and no override field (UAT-4).
   Confirm, Undo, and the version returns.
4. **keyboard.spec.js:** the same core flow using only `keyboard.press` (Tab, Enter, Space,
   Escape). Assert focus is visible and returns to the trigger after closing the move panel.
5. **a11y.spec.js:** on each screen and state (empty, loaded, error, dialog open) run
   `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()` and expect zero
   violations. Do not disable rules to pass; fix the UI or ask.
6. **visual.spec.js:** `expect(page).toHaveScreenshot()` for Overview, Lot detail, Decisions and the
   Move panel, in light and dark, with animations disabled and fixed data (UAT fixture). Update
   baselines only for an intended visual change, and say so in the PR.

## Rules

- Locate by role and accessible name (`getByRole('button', { name: 'Confirm move' })`), never by
  CSS class or test ids unless there is no accessible handle.
- No fixed sleeps; wait on responses or visible states.
- Each spec creates its own term, so specs are independent and can run in parallel.
- CI: add a `client-e2e` job after unit tests; upload the HTML report and traces on failure.

## Report

List specs run and passed, any axe violations (rule, element, fix), and changed screenshot
baselines with a reason.
