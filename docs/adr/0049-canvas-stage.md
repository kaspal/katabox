# 49. Canvas stage for Learn and Visualize

Date: 2026-12-25 · Status: **proposed** (feat/stage-canvas-proof to feat/stage-everywhere; accepted when the maintainer merges it)

## Context
KataBox Mobile 0.9.0 draws the Learn scenes with its own renderer: one Canvas 2D for the
isometric and the flat view, rounded solids with soft shadows, one camera that swings between the
two views, and moves that can be interrupted. The maintainer likes it on the phone and wants it on
desktop. Desktop's scenes (ADR 0042) are SVG: flat tiles in 2D, and still Iso frames for some
topics. A proof on the real topic page came first (three kinds of scene); the maintainer approved
it, and the rest followed. This record describes the finished state.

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
11. **One way to draw.** All 24 scene kinds have a builder. The SVG scenes, the still Iso frames, the
   theme bridge, `isoTopics.ts` and the development switch of the proof are gone, and a test fails
   if the app imports the package's SVG entries. Those stay in the package for the splash, the icon
   and KataBox Arch.
12. **From above only.** Three kinds have no Iso, because they are outlines, geometry and tables:
   `decision`, `plane` and `relations`. They have no switch, whatever view was chosen.
13. **Compare** draws two runs under one player with one view switch. Sorts are always bars there
   (`compareGroup`), with a legend of their own; values that would be under 11 px are left out.
14. **The quiz** shows each question's step, and plays the next one after the right answer. A wrong
   answer moves nothing, because the question can be tried again. A question without a step shows
   the run's first picture, still.
15. **Small pictures** (Home, quick look, Continue, an empty Visualize) are the topic's own scene
   without labels. A still one is drawn once per theme and size on a hidden canvas and kept as a
   bitmap, only once it is seen; only the one that moves has a live stage. The Learn index has one
   picture per subject (`poses/art.ts`), loaded after the page, so it opens as fast as before.
16. **Progress:** the mastery map's Iso view is a scene like any other.
17. **Visualize** (ADR 0027) draws arrays, grids, lists, trees, heaps and graphs as poses, one canvas
   per variable. Single values and maps stay tables. A step moves, a jump cuts, and what changed
   is orange, lifted and marked "•". Large scenes draw only what is in view. The **wide view** puts
   code and drawings over the workspace in the same session; it is never offered below 1000 px, nor
   for a reference or Side by side.
18. **Resolution.** The stage draws two canvas pixels per CSS pixel and lowers its quality when the
   computer is slow. Where that would be more than 4.5 million pixels, as on a maximised 3440 × 1440
   window, the app passes a fixed scale instead (`learn/canvas/resolution.ts`): a whole number of
   canvas pixels per screen pixel, so text stays sharp. The automatic quality is then off.

## What it replaces in ADR 0042
- **K-D3**, the scene rule (SVG in `--viz-*` tokens through the theme bridge): the canvas stage has
  its own shades. Vendoring and `VERSION` stay as they are.
- **K-D4** and **K-D5** (Iso is opt-in per topic, some kinds stay 2D): a scene kind says itself
  whether it is drawn from above only.
- **"Never the layouts"**, for the stage area of the topic page, the inside of Visualize and its
  optional wide view only.

**K-D6 stays:** scenes only read; tracers, steps, narration keys and the "viewed" rules do not
change. So does the rule of at most one moving scene in view; Compare's two runs count as one.
The saved view, speed, viewed topics, links and places keep their settings and their meaning.

## Consequences
- The `motion` package is gone: nothing used it any more.
- Tests can no longer look for SVG elements. They check poses and layout as data instead.
- Colours exist twice, in `tokens.css` and in the package's `THEMES`.
- The renderer uses Canvas 2D paths, `roundRect`, linear and radial gradients, dashed lines,
  `shadowBlur`, `setTransform` and `drawImage`. It is checked in WebView2 on Windows; WebKitGTK on Linux is not tested yet.
