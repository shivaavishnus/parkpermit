---
name: motion-design
description: Add purposeful motion and micro-interactions to ParkPermit with framer-motion — before→after occupancy transitions in the move panel, decision items resolving, toasts, skeletons and page transitions — always honouring prefers-reduced-motion. Use when the user asks for animation, transitions, "make it feel smooth/premium", or micro-interactions.
---

# Motion design

Motion in ParkPermit **explains change**: a bar growing from 12/13 to 13/13 in the move preview,
a resolved decision leaving the list. It never delays work or decorates for its own sake.
Spec: `docs/UI_DESIGN.md` §7.

## Rules

- Durations: 150–200 ms for UI feedback (hover, press, toggle); 300 ms for data transitions
  (before → after bars); 200 ms for list enter and exit. Ease-out for entering, ease-in for leaving.
- One shared config, `client/src/lib/motion.js`, exporting `durations`, `easings` and
  `useMotionSafe()`. That wraps framer-motion's `useReducedMotion()` and returns `{ duration: 0 }`
  transitions when reduced motion is on.
- Animate `transform` and `opacity` (bar fills via `scaleX` with `transform-origin: left`), not
  `width`, `height` or layout-heavy properties, except framer `layout` on list removal.
- Never animate the meaning: the final state (numbers, status word, icon) is correct immediately in
  the DOM and in `aria-live` text. The animation only catches up visually.
- No looping or attention-seeking animation; no parallax; no scroll-jacking. Skeletons pulse only
  while loading.
- The 3D view follows the same reduced-motion rule (`3d-campus-view` skill).

## Patterns

- **Move preview:** `<motion.div style={{ scaleX: pct }} transition={t.data} />` per window, with a
  highlight ring on changed windows for 600 ms.
- **Decision resolved:** `AnimatePresence` + `layout` on the list; exiting item fades and collapses;
  then move focus to the next item.
- **Toast with Undo:** slide and fade in, 6 s timeout, pauses on hover and focus.
- **Approve:** the checklist ticks animate in sequence (≤ 400 ms total), then the button state changes.

## Verify

- With the OS setting "Reduce motion" on, nothing moves and every state is still clear.
- Component tests do not depend on animation timing (mock `framer-motion` or set reduced
  motion in `setup.js`).
