---
name: v0-to-vite
description: Generate ParkPermit screens with Vercel v0 and port the output into the React 18 + Vite client — writing or refining v0 prompts, stripping Next.js/TypeScript specifics, wiring real API hooks in place of mock data, and keeping existing tests green. Use when the user mentions v0, Vercel UI generation, "build the UI from a prompt", or pastes v0-generated code.
---

# v0 → Vite

The prompts live in `docs/V0_PROMPTS.md` and the design spec in `docs/UI_DESIGN.md`. Read both
first. The client is **React 18 + Vite + React Router + TanStack Query**, in JavaScript with JSDoc
(not TypeScript, not Next.js).

## Writing or refining a v0 prompt

- Start from the matching prompt in `docs/V0_PROMPTS.md`; keep its TECH CONSTRAINTS block verbatim.
- Always include: tokens (UI_DESIGN §6), the status rules (icon + word, `load / cap · %`), the
  shift windows, and mock data in the **real API shapes** (UI_DESIGN §8).
- Mock data must be synthetic: use ids and values from `data/fixtures/uat` or the run output.
  Never paste names or records of real people into v0.
- One screen per prompt; ask v0 to list anything it could not satisfy.
- If you change a prompt, update `docs/V0_PROMPTS.md` in the same PR.

## Porting checklist

1. Put the v0 export in a scratch folder outside the repo. Read every file before copying anything.
2. **Dependencies:** add only what the code uses: `tailwindcss` + `@tailwindcss/vite`,
   shadcn/ui components (copy the generated `components/ui/*` into `client/src/components/ui/`),
   `lucide-react`, `framer-motion`, `class-variance-authority`, `clsx`, `tailwind-merge`. Do not
   add `next`. React stays on 18.
3. **Remove Next.js specifics:** `next/link` → `react-router-dom` `Link`; `next/image` → `<img>`
   with width, height and alt; `next/font` → Fontsource import in `main.jsx`; delete
   `"use client"`, `app/` routing, server actions and route handlers.
4. **TypeScript → JS:** if v0 produced `.tsx`, convert to `.jsx`, drop types, and keep important
   types as JSDoc (`@param`, `@typedef`) matching `server/src/engine/types.js`.
5. **Data:** replace `lib/mock-data.js` imports with the hooks in `client/src/api/*`
   (`useAllocation`, `useLot`, `useDecisions`, move preview and commit). Keep loading, empty and
   error states. Never compute allocation rules in the client: occupancy, risk and over come from
   the API.
6. **Keep names and tests:** map v0 components onto existing ones (`LotCard`, `OccupancyBars`,
   `AccessibilityPanel`, `ApplicantTable`, `FlagChip`, `ReasonCell`, `MoveDialog`,
   `DecisionActions`, `KpiStrip`, `ValidationReport`). Restyle and extend them; do not rename
   them. Existing tests query by role and name, so keep accessible names stable or update tests
   deliberately.
7. **Tokens:** CSS variables in `client/src/styles/tokens.css`, mapped in the Tailwind theme. No
   hard-coded hex values in components.
8. **Guardrails:** search the port for anything that adds an override to accessible bays, shows
   medical wording, ranks by name, or auto-approves. Remove it (CLAUDE.md rules 2–5).

## Verify

```bash
npm run lint && npm test -w client && npm run build -w client
```

Then run the `e2e-a11y-testing` skill and the `ui-ux` checklist. Add screenshots (light and dark)
to the PR.
