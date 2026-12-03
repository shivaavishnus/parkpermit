---
name: occupancy-dataviz
description: Design and build ParkPermit's data visualisations — shift strips (per-window occupancy vs capacity), before→after move comparisons, KPI mini-charts (choice-rank split), and accessible-bay meters — accessible, colour-blind safe and readable in light and dark. Use when adding or changing any chart, bar, meter, sparkline or KPI visual.
---

# Occupancy data visualisation

The core question every chart answers: **for each shift window, how full is this lot's general
capacity, and is that safe?** Spec: `docs/UI_DESIGN.md` §5.1 (shift strip), §4.4 (KPIs), §4.7
(before → after).

## Choose the form

| Question                                                                                    | Form                                                                 |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| How full is each window of a lot?                                                           | Shift strip: 3 horizontal bars, cap marker at 100%, guide at 90%     |
| What does this move change?                                                                 | Paired shift strips, before → after, changed windows highlighted     |
| How well did we meet choices?                                                               | Single stacked bar 1st / 2nd / 3rd + the numbers                     |
| Accessible bays                                                                             | Meter `used / total` with ♿, never compared or ranked across people |
| Many lots at once                                                                           | Small multiples of the same strip, same scale, at-risk first         |
| Avoid pies, gauges, 3D charts outside the campus view, dual axes and area charts for these. |

## Build

- Hand-written SVG or HTML/CSS bars are preferred: the data is tiny, and this keeps the bundle small
  and full control over accessibility. Use a charting library only if a later need justifies it.
- Scale is always **0 → max(capacity, load)**; never truncate the axis. Over-capacity extends past
  the 100% marker with the hatch pattern.
- Colours from design-system tokens (`*-fill`); status also as icon + word next to the chart; the
  hatch makes _over_ readable in greyscale.
- Labels on the bars (`12/13`), not only in tooltips; `tabular-nums`.
- Every chart has a text alternative: `role="img"` + full `aria-label`, or a visually hidden
  table. Shift strip label example: "Early 05–13: 13 of 13 bays, 100%, near capacity".
- Night is labelled "21–05" (it wraps midnight); never split it into two bars.
- `past_peak_count` is never drawn on the same scale as current load; show it as a separate
  labelled number ("includes visitors and contractors · context only").

## Verify

- Values in the chart equal the API values (unit test with the UAT run: LOT-A car early 13/13,
  night 9/13).
- Readable in greyscale, in dark mode and at 200% zoom; axe passes.
