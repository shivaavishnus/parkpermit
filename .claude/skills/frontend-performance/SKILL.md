---
name: frontend-performance
description: Keep ParkPermit's client fast — bundle budgets, code-splitting (3D and charts lazy-loaded), TanStack Query caching, debounced move previews under 500 ms, table virtualisation, font loading, and Lighthouse CI scores. Use when the UI feels slow, a bundle grows, adding a heavy dependency (three.js, chart libs), or asked for performance/Core Web Vitals/Lighthouse work.
---

# Frontend performance

Targets come from the PRD: move preview < 500 ms, allocation of 500 applicants < 2 s, plus these
budgets:

| Budget                                                  | Target                             | How to check                           |
| ------------------------------------------------------- | ---------------------------------- | -------------------------------------- |
| Initial JS (gzip)                                       | ≤ 200 kB                           | `npm run build -w client` chunk report |
| 3D campus chunk (gzip)                                  | ≤ 250 kB, loaded only on `/campus` | same                                   |
| LCP on Overview (local, throttled)                      | ≤ 2.0 s                            | Lighthouse                             |
| INP                                                     | ≤ 200 ms                           | Lighthouse or Web Vitals in dev        |
| Lighthouse performance / accessibility / best practices | ≥ 90 / 100 / 95                    | `npx @lhci/cli autorun`                |
| Move preview round trip                                 | < 500 ms (p95 on fixture data)     | Playwright timing in `move.spec.js`    |

## Techniques

- **Code-split routes** with `React.lazy`; the 3D view, Audit and Approve load on demand.
  Prefetch the Lot detail chunk on lot-card hover.
- **Data:** TanStack Query with sensible `staleTime` (allocation 30 s; invalidate on move,
  decision and approve). Keep previous data while refetching to avoid layout jumps. Never
  refetch the whole allocation on each preview; the preview endpoint returns only what changes.
- **Move preview:** debounce target changes by 200–300 ms, cancel in-flight requests
  (`AbortController` via the query `signal`), show a skeleton only after 150 ms.
- **Tables:** paginate at 25; switch to virtualisation (`@tanstack/react-virtual`) only beyond
  ~200 rendered rows.
- **Fonts:** Fontsource Nunito Sans, only the weights used (400/600/700/800), `font-display: swap`.
- **Icons:** import lucide icons individually; no icon fonts.
- **Images:** none expected; if added, use sized SVG or modern formats with explicit dimensions.
- **Measure before optimising:** use the build report, React Profiler and Lighthouse. Record
  before and after numbers in the PR.

## CI

Add a `client-build` job that fails if initial JS exceeds the budget (simple script reading
`dist/assets/*.js` sizes) and, optionally, `lhci autorun` against `vite preview`.
