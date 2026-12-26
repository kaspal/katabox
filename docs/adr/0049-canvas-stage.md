# 49. Canvas stage for Learn

Date: 2026-12-25 · Status: **proposed** (feat/stage-canvas-proof; accepted only when the maintainer says so)

## Context
KataBox Mobile 0.9.0 draws the Learn scenes with its own renderer: one Canvas 2D for the
isometric and the flat view, rounded solids with soft shadows, one camera that swings between the
two views, and moves that can be interrupted. The maintainer likes it on the phone and wants it on
desktop. Desktop's scenes (ADR 0042) are SVG: flat tiles in 2D, and still Iso frames for some
topics. Before every scene is ported, a proof on the real topic page has to be approved.

## Decision
1. **A second renderer (D1).** The canvas stage is a second entry of the shared package,
   `@katabox/stage/canvas` (`src/canvas/` in `katabox-stage`), copied from `katabox-mobile`
   `5c1f2fb`. That copy is the source from now on. The SVG entries do not change, so KataBox Arch
   does not either. It is vendored like the rest of `packages/stage` and never edited here.
2. **Builders next to the tracers (D2).** `apps/desktop/src/learn/poses/` turns a run's snapshots
   into one `Shot` (how the run is filmed) and one pose per step. Builders are pure: no React, no
   i18next (texts come through the `Words` interface), no animation. Mobile will vendor them.
   Going from pose to pose is the renderer's work. The one change to mobile's builders is the
   largest scale (`KMAX`, 78 pixels per unit instead of 50 to 60), so a scene fills a desktop pane.
3. **Sand at rest (D3).** A resting block is sand; colour means that something is happening.
   `ROLE_FAMILY` and `poses/families.ts` decide the colours, and the legend shows the same ones.
4. **Themes (D4).** All five themes stay. Their shades live in the package (`THEMES`), because a
   canvas cannot read CSS tokens. Paper and Ink keep the shades approved with the proof;
   Blueprint, Paper-HC and Ink-HC are `tokens.css` colour by colour, and a test keeps them equal.
   Text on every solid and in every label reaches 4.5:1, and 7:1 in high contrast. High contrast
   has full outlines and no floor lines, shadows or halos, and each state also has a line pattern
   of its own (`MARKS`), on the pieces and in the legend.
5. **The stage area's layout (D5).** On the topic page the scene fills its pane, with the counters,
   the Iso / 2D switch and the legend button on it; the narration, one player row and a "Your
   input" popover follow. The panes, the header, the tabs, the shortcuts and the density stay.
6. **Motion.** One canvas and one frame loop per page, which runs only while something moves and
   never in a hidden window. Moves follow the player: the step delays stay (1500, 850, 420,
   200 ms) and moves run at 0.9, 1.25, 2.4 and 5 times their speed, so the longest swap (920 ms)
   always ends before the next step. A test checks it. Reduced motion and motion off show each
   step finished at once.
7. **Nothing is covered.** `problemsOf` checks every step of every default and preset run, in both
   views and three languages, on stage sizes and control places measured in the app
   (`poses/spaces.json`). `pnpm test` runs each topic's own input on two
   panes and its lesson on the smallest; `KB_LAYOUT_FULL=1` runs the whole matrix, which takes
   minutes.
8. **Zoom and pan.** Ctrl and the wheel (or a trackpad pinch) zoom at the pointer. Without Ctrl
   the wheel scrolls the page, unless the scene was clicked. Dragging moves a zoomed scene,
   double-click zooms in or goes back, and + - 0 and Shift with an arrow do the same by keyboard.
   A "Whole scene" button is there whenever part of the scene is out of view.
9. **A legend that is true.** `poses/legend.ts` adds the looks a scene has beyond the tracer's
   roles and leaves out roles it never shows; a test compares it with every pose of every run.
10. **Two arrangements.** A builder may offer a second one for wide panes (rows beside a tree
   instead of below it). `sceneFor` takes the one that shows clearly larger, judged over both views.
11. **The proof ships to nobody.** It covers the scene kinds `bars`, `tree` and `grid` (23 topics),
   behind a "New graphics" switch that exists only in development builds (`import.meta.env.DEV`);
   production builds do not contain the code.

## What it replaces in ADR 0042
Where the new graphics are used, and once this is accepted:
- **K-D3** (Learn scenes draw SVG in `--viz-*` tokens through the theme bridge): the canvas stage
  has its own shades.
- **K-D4** and **K-D5** (Iso is opt-in per topic, some kinds stay 2D): a scene kind says itself
  whether it is 2D only.
- **"Never the layouts"**, for the stage area of the topic page only.

**K-D6 stays:** scenes only read; tracers, steps, narration keys and the "viewed" rules do not
change. So does the rule of at most one moving scene in view.

## Consequences
- Two renderers live side by side until Learn, the thumbnails, Home, Progress and Visualize have
  all moved; only then can the SVG scenes go.
- Tests can no longer look for SVG elements. They check poses and layout as data instead.
- Colours exist twice, in `tokens.css` and in the package's `THEMES`.
- Compare, quiz frames and thumbnails keep today's scenes for now.
