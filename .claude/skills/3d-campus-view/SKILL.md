---
name: 3d-campus-view
description: Build or change ParkPermit's optional 3D campus view with three.js / React Three Fiber — lots as bay-tile grids that fill per shift window, a shift scrubber, lot selection, plus the required accessible fallbacks (HTML overlay, table toggle, 2D SVG map, reduced motion) and a performance budget. Use for any 3D, WebGL, three.js, R3F, "3D website", "immersive" or "campus map" work.
---

# 3D campus view

Spec: `docs/UI_DESIGN.md` §4.10, v0 starting point: Prompt 7 in `docs/V0_PROMPTS.md`.
The 3D view **explains** shift sharing (UAT-3) and lot pressure at a glance. It is an optional
enhancement, never the only place data appears.

## Stack (React 18)

`three`, `@react-three/fiber@8`, `@react-three/drei@9`. Version 9 of fiber needs React 19; do
not upgrade one without the other. Load the route with `React.lazy` so `three` is its own chunk.

## Scene model

- Data in: the allocation response (`lots[lotId].{car,bike}.{load,generalCap,accessibleCap,accessibleUsed}`)
  and the selected window (`early|afternoon|night`). The component derives nothing about
  allocation rules: occupancy, risk and over come from the API.
- Each lot: grid of tiles = `generalCap` general + `accessibleCap` accessible + visitor + reserved
  (from `lot.car`/`lot.bike` specs). Occupied general tiles for the window = `load[window]`; overflow
  beyond `generalCap` is drawn as hatched extra tiles. Accessible tiles are distinct, show ♿, and
  never change with the window (accessible bays are not shift-shared).
- Use `InstancedMesh` for tiles (one per state), simple `MeshStandardMaterial`s, no textures; text
  via drei `Text` sparingly. `frameloop="demand"` and `invalidate()` on changes.
- Camera: isometric-ish perspective, `OrbitControls` with damping, clamped polar angle and zoom; no
  free flight.

## Accessibility (required, not optional)

- `<Canvas aria-hidden>`. Beside it, an HTML list of lots as buttons, e.g.
  `aria-label="Library Lot, early shift 13 of 13 car bays, near capacity, accessible 2 of 2"`, which
  selects the same lot as clicking in 3D.
- A _Show as table_ toggle that renders the same numbers.
- `prefers-reduced-motion`: no camera tweening or tile animation; jump to the end state.
- WebGL check (`document.createElement('canvas').getContext('webgl2')`) fails, or the render
  errors (error boundary) → render the 2D SVG campus map.
- Status colours come from the design-system tokens; tooltips repeat icon + word.

## Performance budget

- 3D chunk ≤ 250 kB gzipped (`npm run build -w client` and read the chunk sizes).
- ≤ 60 draw calls, 60 fps on a mid-range laptop; inspect with `r3f-perf` in dev only.
- No work in `useFrame` unless animating; dispose geometries and materials on unmount.

## Tests

- Unit-test the pure mapping `lotToTiles(lot, window)` (counts per tile state, overflow,
  accessible unchanged across windows) with Vitest.
- Component tests mock the Canvas (`vi.mock('@react-three/fiber')`) and test the HTML overlay,
  the table toggle and the fallback path by role and name.
- Playwright: a smoke test that the view loads, switching windows updates the overlay labels,
  and axe reports no violations (see `e2e-a11y-testing`).
