---
name: design-system
description: Build and maintain ParkPermit's design system — CSS-variable tokens (light/dark), Tailwind theme, shadcn/ui primitives, status semantics (within/near/over capacity), typography, spacing, focus and contrast. Use when adding or changing colours, fonts, spacing, components' visual style, theming or dark mode, or when a component hard-codes styles.
---

# Design system

Source of truth: `docs/UI_DESIGN.md` §5–§6. Tokens live in `client/src/styles/tokens.css`;
components never hard-code colours, font sizes or radii.

## Tokens

- Define every token as a CSS variable on `:root`, redefine it for dark mode under
  `@media (prefers-color-scheme: dark)` (when the user has not chosen light) and under
  `[data-theme="dark"]`, and map it into the Tailwind theme (`bg-surface`, `text-ink`, `text-ok`, …).
- **Contrast is measured, not eyeballed.** Before adding or changing a colour, compute its WCAG
  ratio against every background it sits on (text ≥ 4.5:1, large text and UI parts ≥ 3:1):
  ```bash
  node -e "const L=h=>{const c=h.match(/\w\w/g).map(x=>parseInt(x,16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};const [a,b]=process.argv.slice(1).map(L).sort((x,y)=>y-x);console.log(((a+.05)/(b+.05)).toFixed(2))" 0f6e67 ffffff
  ```
  Record the ratio in the UI_DESIGN §6 table.
- Brand accent `#e4572e` is decorative only (3.7:1). Text uses `--accent-ink`.

## Status semantics (one helper, used everywhere)

`statusOf(pct)` → `{ key: 'ok'|'risk'|'over', label, Icon }` with < 0.9 → _Within capacity_,
≥ 0.9 → _Near capacity_, > 1 → _Over capacity_. Take the threshold from the API (risk and over
flags) when present rather than recomputing. Every rendering shows icon + word; bars also get
the hatch pattern for _over_.

## Components

- Base primitives: shadcn/ui (Radix) in `client/src/components/ui/`: Button, Badge, Card, Table,
  Dialog, Sheet, Tabs, Tooltip, Toast, Select, Checkbox, Textarea, Skeleton.
- Domain components wrap them: `StatusBadge`, `FlagChip`, `ShiftStrip`, `LotCard`, `ReasonCell`,
  `KpiCard`. One variant API (`cva`) per component; no one-off class soup in pages.
- Typography: Nunito Sans via Fontsource, `tabular-nums` for figures, scale 14/16/18/22/28/36.
- Focus: `focus-visible:outline-2 outline-offset-2 outline-primary` on everything interactive.

## Change checklist

1. Token or variant added in one place; no literal hex values in JSX (`grep -rn "#[0-9a-fA-F]\{6\}" client/src --include=*.jsx`).
2. Light and dark both checked; contrast recorded.
3. Component tests still pass; snapshot or Playwright screenshots updated deliberately.
4. `docs/UI_DESIGN.md` updated if a token, status or component contract changed.
