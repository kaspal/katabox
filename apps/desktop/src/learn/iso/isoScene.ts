// Iso views (ADR 0042, K3): the same snapshot the 2D scene reads, drawn with the stage's
// isometric vocabulary (prisms on a floor, tags), through packages/stage. Pure: a step in,
// display lists out (K-D6: scenes only read snapshots). One builder per scene kind that has
// an Iso view; `isoTopics.ts` decides which topics offer it.
import { P, SHAPES, Scene, layersOf, ngon, type Family, type Theme, type VNode } from "@katabox/stage";
import type { SceneOutput } from "@katabox/stage/react";
import type { Role, SceneKind, Step } from "../engine/types";
import { ROLE_FAMILY } from "../stage/tiles";

/** Ground units between neighbouring cells of a row. */
const GAP = 1.15;
// Face text sizes are in ground units (the stage draws top-face text in perspective).
const CUBE = SHAPES.cube(0.92);
const SLAB = SHAPES.slab(0.94, 0.94, 0.16);
/** How high the compared item floats (the stage lifts the tile being compared). */
const LIFT = 0.35;

const famOf = (role: Role | undefined): Family => ROLE_FAMILY[role ?? "idle"];

export type IsoArgs = { step: Step; scene: SceneKind; maxValue: number; theme: Theme; alt: string };

/** An array row (array, merge, bars): one cube per item, bars as columns by value. */
function row(sc: Scene, step: Step, scene: SceneKind, maxValue: number) {
  const n = step.items.length;
  const hidden = new Set(step.hidden ?? []);
  const bars = scene === "bars";
  const slots = Math.max(n, step.capacity ?? 0);
  sc.floor({ x0: -0.8, x1: slots * GAP - 0.35, y0: -0.9, y1: step.aux ? 2.9 : 0.9 });
  step.items.forEach((it, p) => {
    if (hidden.has(it.id)) return;
    const role = step.roles[p] ?? "idle";
    const lifted = step.lifted === p;
    const h = bars ? 0.25 + (2.6 * it.value) / Math.max(1, maxValue) : 0.55;
    sc.prism({
      x: p * GAP,
      y: 0,
      z: lifted ? 0.9 : role === "compare" ? LIFT : 0,
      h,
      ring: CUBE,
      fam: famOf(role),
      text: String(it.text ?? it.value),
      fs: n > 12 ? 0.28 : 0.36,
      dim: role === "out",
      id: `iso-${it.id}`,
    });
  });
  step.aux?.cells.forEach((c, k) => {
    if (!c) return;
    const x = ((step.aux!.offset ?? 0) + k) * GAP;
    sc.prism({ x, y: 2, h: 0.45, ring: CUBE, fam: famOf(step.aux!.roles?.[k]), text: String(c.text ?? c.value), fs: 0.3, id: `iso-aux-${c.id}` });
  });
}

/** Pointer tags on the floor in front of the row. */
function pointers(sc: Scene, step: Step, theme: Theme) {
  const seen = new Map<number, number>();
  for (const p of step.pointers) {
    const k = seen.get(p.at) ?? 0;
    seen.set(p.at, k + 1);
    const col = p.tone === "pivot" ? theme.fam.violet[2] : p.tone === "j" ? theme.fam.orange[2] : p.tone === "key" ? theme.fam.yellow[2] : theme.pkt.info;
    sc.tag(p.at * GAP + 0.55 + k * 0.5, 0.55 + k * 0.5, p.label, col);
  }
}

/** Towers of Hanoi: three pegs, disks as stacked cylinders sized by disk number. */
function hanoi(sc: Scene, step: Step) {
  const pegs = step.pegs ?? [];
  const most = Math.max(1, ...pegs.flat());
  sc.floor({ x0: -1.6, x1: pegs.length * 3.2 - 1.6, y0: -1.6, y1: 1.6 });
  pegs.forEach((disks, k) => {
    const x = k * 3.2;
    sc.prism({ x, y: 0, h: 0.2 + disks.length * 0.32 + 0.6, ring: ngon(12, 0.12, 0), fam: "sand", noShadow: true, id: `peg-${k}` });
    disks.forEach((d, j) => {
      const top = j === disks.length - 1;
      sc.prism({
        x,
        y: 0,
        z: j * 0.32,
        h: 0.3,
        ring: ngon(24, 0.3 + (1.1 * d) / most, 0),
        fam: top && step.roles[k] ? famOf(step.roles[k]) : d % 2 ? "violet" : "blue",
        noShadow: j > 0,
        text: top ? String(d) : undefined,
        fs: 0.34,
        id: `disk-${d}`,
      });
    });
  });
}

/** Grids and boards: a slab per cell, walls and queens raised. */
function cells(sc: Scene, step: Step) {
  const g = step.grid;
  const b = step.board;
  const rows = g?.rows ?? b?.rows ?? 0;
  const cols = g?.cols ?? b?.cols ?? 0;
  sc.floor({ x0: -0.6, x1: cols - 0.4, y0: -0.6, y1: rows - 0.4 });
  const path = new Set(g?.path ?? b?.path ?? []);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      const role = (g?.roles ?? b?.roles ?? {})[k];
      const wall = g ? g.cells[k] === 1 : false;
      const start = g?.start?.[0] === r && g.start[1] === c;
      const goal = g?.goal?.[0] === r && g.goal[1] === c;
      const label = g ? (start ? "S" : goal ? "G" : g.text[k]) : b!.cells[k] || undefined;
      const queen = b ? b.cells[k] === "Q" : false;
      sc.prism({
        x: c,
        y: r,
        h: wall ? 0.75 : queen ? 0.6 : role ? 0.24 : 0.12,
        ring: SLAB,
        fam: wall ? "sand" : path.has(k) && !role ? "green" : role ? famOf(role) : start || goal ? "yellow" : "sand",
        thin: !role && !wall,
        noShadow: true,
        text: label,
        fs: cols > 10 ? 0.24 : 0.32,
        id: `cell-${k}`,
      });
    }
  }
}

/** The kinds with an Iso builder. */
export const ISO_KINDS: readonly SceneKind[] = ["array", "merge", "bars", "hanoi", "grid", "board"];

export function isoScene({ step, scene, maxValue, theme, alt }: IsoArgs): SceneOutput {
  const sc = new Scene(theme);
  if (scene === "hanoi") hanoi(sc, step);
  else if (scene === "grid" || scene === "board") cells(sc, step);
  else {
    row(sc, step, scene, maxValue);
    pointers(sc, step, theme);
  }
  const layers: VNode[] = layersOf(sc.build());
  return { layers, alt };
}

/** Screen position of a row's item in Iso (tests: the view flips without reordering). */
export const isoOfItem = (p: number): [number, number] => P(p * GAP, 0, 0);
