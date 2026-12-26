# 42. Stage visual language

Date: 2026-11-28 · Status: proposed (chore/stage-k0-vendor; decisions approved by the maintainer on 2026-11-25)

> [ADR 0049](0049-canvas-stage.md) replaces K-D3's scene rule and bridge, K-D4, K-D5 and part of
> "never the layouts". Themes, type, vendoring, K-D6 and the motion rules stand.

## Context
KataBox and its sister app KataBox Arch now share one visual language, the *stage*: three
themes, ink-outlined solid pieces, colour families and an optional isometric view. Arch adopted
it first (Arch ADR 0012) and proved the shared renderer, `github.com/kaspal/katabox-stage`, in
its milestones A2 to A6. KataBox is a study desk with dense screens on purpose, so the redesign
changes the skin and the visualizations, never the layouts. The approved screen spec and the
lesson samples are the planning chat's "Stage redesign" reference pages.

## Decision
1. **Themes (K-D1):** Paper (light, the default), Ink (dark, the default dark theme) and
   Blueprint (optional). The two high-contrast themes become Paper-HC and Ink-HC, with text at
   7:1 or more. Every theme passes the token contrast test.
2. **Type (K-D2):** Inter and JetBrains Mono stay (already bundled). Headings stay sans; numbers
   and code are mono.
3. **Shared renderer (K-D3):** Learn scenes render through `packages/stage`, vendored from
   `katabox-stage` by `scripts/sync-stage.mjs <commit>` (the same script as Arch).
   `packages/stage/VERSION` records the commit and a SHA-256 over the copied files;
   `pnpm versions:check` (and `pnpm stage:check`) recompute it, so an edit made in KataBox instead
   of upstream fails CI. `packages/stage` is never edited here: changes go upstream first and are
   re-vendored. The package has no dependencies of its own; it uses the app's React (Vite
   `dedupe`, and `paths` in `tsconfig.json` for the React types).
   The scene rule becomes: **scenes use `--viz-*` tokens and the stage theme bridge**; the bridge
   maps the stage's colour families to `--viz-*` tokens, so the contrast test still covers every
   colour a scene draws.
4. **Iso is opt-in per topic (K-D4):** a code-side allow-list, `learn/isoTopics.ts`. content.db
   and its schema do not change.
5. **Iso candidates (K-D5):** Array, Slots, Bars, List, MonoStack, Buckets, Hash, Heap, Tree,
   Graph, Grid, Hanoi, Board, Growth. Tables, text and geometry stay 2D: DPTable, Relations,
   Timeline, Plane, Bits, String, Recursion, Decision.
6. **Scenes only read (K-D6):** tracers, steps, narration keys and the "viewed" rules do not
   change for the restyle. Scenes read snapshots and nothing else.
7. **Motion:** at most one moving scene in view on a KataBox screen; off-screen thumbnails are
   paused; a self-sizing scene measures itself only when visible; reduced motion shows still
   frames and the new "off" setting stops all scene motion.

## Consequences
- A second repository to review and vendor; the hash check keeps `VERSION` honest, and when the
  stage repository sits next to this one the check also compares every file with that commit.
- The redesign lands in milestones K1 (themes and chrome), K2 (Learn scenes in 2D), K3 (Iso
  views), K4 (Home, Learn index, Progress), K5 (Library and workspace), K6 (new Foundations
  lessons) and K7 (release 1.0.0-beta.3).
- New appearance settings (theme, motion, visualizations default) live in the settings table and
  join the export allow-list; no user.db migration.
