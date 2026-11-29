// Iso views (ADR 0042, K3): the same snapshot the 2D scene reads, drawn with the stage's
// isometric vocabulary (prisms on a floor, tags), through packages/stage. Pure: a step in,
// display lists out (K-D6: scenes only read snapshots). One builder per scene kind that has
// an Iso view; `isoTopics.ts` decides which topics offer it.
import { P, SHAPES, Scene, UV, g, h, layersOf, ngon, type Family, type Theme, type VNode } from "@katabox/stage";
import { layoutForest } from "../engine/layout";
import { layoutGraph } from "../engine/graphLayout";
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

export type IsoArgs = {
  step: Step;
  scene: SceneKind;
  maxValue: number;
  theme: Theme;
  alt: string;
  /** A node note in the UI language ("@key" notes are translated by the caller). */
  noteText?: (note: string) => string;
};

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

/** Grids and boards (F2): flat slabs, walls kept low (a quarter of a cell) so nothing hides
 * behind them, labels on the slab tops (start, goal and queens on posts), and the path as a
 * raised ribbon. */
const WALL_H = 0.25;

function cells(sc: Scene, step: Step): void {
  const g = step.grid;
  const b = step.board;
  const rows = g?.rows ?? b?.rows ?? 0;
  const cols = g?.cols ?? b?.cols ?? 0;
  sc.floor({ x0: -0.6, x1: cols - 0.4, y0: -0.6, y1: rows - 0.4 });
  const pathCells = g?.path ?? b?.path ?? [];
  const path = new Set(pathCells);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = r * cols + c;
      const role = (g?.roles ?? b?.roles ?? {})[k];
      const wall = g ? g.cells[k] === 1 : false;
      const start = g?.start?.[0] === r && g.start[1] === c;
      const goal = g?.goal?.[0] === r && g.goal[1] === c;
      const label = g ? (start ? "S" : goal ? "G" : g.text[k]) : b!.cells[k] || undefined;
      const queen = b ? b.cells[k] === "Q" : false;
      // A plain open grid cell is just floor, so walls read as the raised tiles they are.
      if (g && !wall && !role && !start && !goal && label === undefined && !path.has(k)) continue;
      sc.prism({
        x: c,
        y: r,
        h: wall ? WALL_H : queen ? 0.2 : role ? 0.12 : 0.06,
        ring: SLAB,
        fam: wall ? "sand" : path.has(k) && !role ? "green" : role ? famOf(role) : start || goal ? "yellow" : "sand",
        thin: !role && !wall && !queen,
        noShadow: true,
        // Start, goal and queens ride on posts; every other label sits on its slab's top (with
        // low walls nothing hides it, and a post per cell would bury the grid).
        tag: start || goal || queen ? label : undefined,
        text: start || goal || queen ? undefined : label,
        fs: cols > 10 ? 0.26 : 0.34,
        id: `cell-${k}`,
      });
    }
  }
  // The path: a raised ribbon through the cell centres, above the slabs and low walls.
  if (pathCells.length > 1) {
    const pts = pathCells.map((k) => P(k % cols, Math.floor(k / cols), WALL_H + 0.08));
    const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
    sc.overlay(
      h("g", { class: "stg-ribbon" }, [
        h("path", { d, fill: "none", stroke: sc.theme.ink, "stroke-width": 7, "stroke-linecap": "round", "stroke-linejoin": "round", opacity: 0.85 }),
        h("path", { d, fill: "none", stroke: sc.theme.fam.green[1], "stroke-width": 4, "stroke-linecap": "round", "stroke-linejoin": "round" }),
      ]),
    );
  }
}

// --- Node-link scenes (F1): the 2D layout on the floor, straight edges, values on posts. ---

const NODE = SHAPES.cyl(0.42);

/** Straight floor edges between ground points, drawn under the bodies (an edge layer of this
 * adapter; the stage's wires are grid-routed, which tangles graphs). */
function floorEdges(theme: Theme, edges: Edge[]): VNode {
  const kids: VNode[] = [];
  for (const e of edges) {
    const [x1, y1] = P(e.a[0], e.a[1], 0.02);
    const [x2, y2] = P(e.b[0], e.b[1], 0.02);
    const active = e.role && e.role !== "idle";
    const stroke = active ? theme.fam[famOf(e.role)][2] : theme.ink;
    kids.push(
      h("line", { x1, y1, x2, y2, stroke, "stroke-width": active ? 4 : 2, "stroke-linecap": "round", opacity: e.role === "out" ? 0.35 : 0.8 }),
    );
    if (e.arrow) {
      // An arrowhead short of the target node (directed graphs, next links).
      const L = Math.hypot(x2 - x1, y2 - y1) || 1;
      const [ux, uy] = [(x2 - x1) / L, (y2 - y1) / L];
      const tip: [number, number] = [x2 - ux * 22, y2 - uy * 22];
      const back: [number, number] = [tip[0] - ux * 10, tip[1] - uy * 10];
      const pts = [tip, [back[0] - uy * 6, back[1] + ux * 6], [back[0] + uy * 6, back[1] - ux * 6]] as const;
      kids.push(h("polygon", { points: pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), fill: stroke }));
    }
    if (e.label) {
      const [mx, my] = P((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, 0.02);
      kids.push(h("text", { x: mx, y: my - 4, "text-anchor": "middle", "font-size": 11, "font-weight": 800, fill: theme.ink, "font-family": "JetBrains Mono,ui-monospace,monospace" }, [], e.label));
    }
  }
  return g({ class: "stg-edges" }, kids);
}

/** A node: a short cylinder in its role's family, its value on a post above it. */
function node(sc: Scene, id: string, at: [number, number], text: string, role: Role | undefined) {
  sc.prism({ x: at[0], y: at[1], h: role && role !== "idle" ? 0.55 : 0.4, ring: NODE, fam: famOf(role), tag: text, dim: role === "out", id });
}

type Edge = { a: [number, number]; b: [number, number]; role?: Role; label?: string; arrow?: boolean };

/** Notes under nodes (a distance, a count, "visited"), as small floor labels in front of them. */
function nodeNotes(sc: Scene, notes: { at: [number, number]; note: string }[], text: (n: string) => string) {
  const kids: VNode[] = [];
  for (const { at, note } of notes) {
    const [x, y] = P(at[0] + 0.55, at[1] + 0.55, 0);
    const label = text(note);
    const w = Math.max(18, label.length * 6.6 + 10);
    kids.push(
      h("rect", { x: x - w / 2, y: y - 7, width: w, height: 15, rx: 7.5, fill: sc.theme.card, stroke: sc.theme.ink, "stroke-width": 1.2 }),
      h("text", { x, y: y + 4, "text-anchor": "middle", "font-size": 10, "font-weight": 800, fill: sc.theme.ink, "font-family": "JetBrains Mono,ui-monospace,monospace" }, [], label),
    );
  }
  if (kids.length) sc.overlay(h("g", { class: "stg-notes" }, kids));
}

/** The scene's helper row (an output order, a parent array…), as cubes in front of the floor. */
function auxCubes(sc: Scene, step: Step, pts: readonly [number, number][]) {
  if (!step.aux || pts.length === 0) return;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), y = Math.max(...ys) + 2.6;
  sc.floor({ x0: x0 - 0.8, x1: x0 + Math.max(1, step.aux.cells.length) * GAP - 0.3, y0: y - 0.8, y1: y + 0.8 });
  step.aux.cells.forEach((c, k) => {
    if (!c) return;
    sc.prism({ x: x0 + ((step.aux!.offset ?? 0) + k) * GAP, y, h: 0.4, ring: CUBE, fam: famOf(step.aux!.roles?.[k]), text: String(c.text ?? c.value), fs: 0.3, id: `iso-aux-${c.id}` });
  });
}

/** A floor just around the given ground points. */
function floorAround(sc: Scene, pts: readonly [number, number][], pad = 1.3) {
  if (pts.length === 0) return;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  sc.floor({ x0: Math.min(...xs) - pad, x1: Math.max(...xs) + pad, y0: Math.min(...ys) - pad, y1: Math.max(...ys) + pad });
}

/** Trees (and forests): the tidy 2D layout, columns along u and depth along v. */
function forest(sc: Scene, step: Step, text: (n: string) => string): Edge[] {
  const nodes = step.forest ?? [];
  const { at } = layoutForest(nodes);
  const ground = (id: number): [number, number] => {
    const p = at.get(id) ?? { x: 0, depth: 0 };
    return UV(p.x * 2.6, p.depth * 2.4);
  };
  floorAround(sc, nodes.map((n) => ground(n.id)));
  const edges: Edge[] = [];
  for (const n of nodes) {
    if (n.parent !== null && at.has(n.parent)) edges.push({ a: ground(n.parent), b: ground(n.id), label: n.edge });
    node(sc, `t-${n.id}`, ground(n.id), n.text, n.role);
  }
  nodeNotes(sc, nodes.filter((n) => n.note).map((n) => ({ at: ground(n.id), note: n.note! })), text);
  auxCubes(sc, step, nodes.map((n) => ground(n.id)));
  return edges;
}

/** Heaps: the complete tree over the array's positions (the 2D layout), values on posts. */
function heapTree(sc: Scene, step: Step): Edge[] {
  const n = step.heap ?? step.items.length;
  const levels = Math.max(1, Math.floor(Math.log2(Math.max(1, n))) + 1);
  const width = 2 ** (levels - 1);
  const ground = (i: number): [number, number] => {
    const d = Math.floor(Math.log2(i + 1));
    const k = i - (2 ** d - 1);
    return UV((((k + 0.5) * width) / 2 ** d) * 2.6, d * 2.4);
  };
  floorAround(sc, Array.from({ length: Math.min(n, step.items.length) }, (_, i) => ground(i)));
  const edges: Edge[] = [];
  for (let i = 0; i < n && i < step.items.length; i++) {
    if (i > 0) edges.push({ a: ground(Math.floor((i - 1) / 2)), b: ground(i) });
    const it = step.items[i]!;
    node(sc, `h-${it.id}`, ground(i), String(it.text ?? it.value), step.roles[i]);
  }
  return edges;
}

/** Graphs: the force layout (the same positions as 2D) on the floor. */
function graph(sc: Scene, step: Step, text: (n: string) => string): Edge[] {
  const gd = step.graph!;
  const { pos } = layoutGraph(gd.n, gd.edges);
  const xs = pos.map((p) => p.x), ys = pos.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(1, maxX - minX, maxY - minY);
  const ground = (i: number): [number, number] => UV(((pos[i]!.x - minX) / span) * 9, ((pos[i]!.y - minY) / span) * 7);
  const pts = pos.map((_, i) => ground(i));
  sc.floor({ x0: Math.min(...pts.map((p) => p[0])) - 1.2, x1: Math.max(...pts.map((p) => p[0])) + 1.2, y0: Math.min(...pts.map((p) => p[1])) - 1.2, y1: Math.max(...pts.map((p) => p[1])) + 1.2 });
  const roleOf = new Map(gd.nodes.map((v) => [v.id, v.role]));
  for (let i = 0; i < gd.n; i++) node(sc, `g-${i}`, pts[i]!, String(gd.nodes.find((v) => v.id === i)?.text ?? i), roleOf.get(i));
  nodeNotes(sc, gd.nodes.filter((v) => v.note && v.id < pts.length).map((v) => ({ at: pts[v.id]!, note: v.note! })), text);
  auxCubes(sc, step, pts);
  return gd.edges.map((e) => ({ a: pts[e.u]!, b: pts[e.v]!, role: e.role, label: gd.weighted ? String(e.label ?? e.w) : undefined, arrow: gd.directed }));
}

/** Linked lists: nodes in a row, next links as edges, labels (head, curr…) as floor tags. */
function list(sc: Scene, step: Step, theme: Theme): Edge[] {
  const ld = step.list!;
  const index = new Map(ld.nodes.map((nd, k) => [nd.id, k]));
  const ground = (k: number): [number, number] => [k * 1.9, 0];
  sc.floor({ x0: -1.2, x1: Math.max(1, ld.nodes.length) * 1.9 - 0.7, y0: -1.2, y1: 1.6 });
  ld.nodes.forEach((nd, k) => node(sc, `l-${nd.id}`, ground(k), String(nd.value), nd.role));
  const seen = new Map<number, number>();
  for (const l of ld.labels) {
    const k = index.get(l.id);
    if (k === undefined) continue;
    const off = seen.get(k) ?? 0;
    seen.set(k, off + 1);
    const col = l.tone === "pivot" ? theme.fam.violet[2] : l.tone === "j" ? theme.fam.orange[2] : l.tone === "key" ? theme.fam.yellow[2] : theme.pkt.info;
    sc.tag(k * 1.9 + 0.5 + off * 0.45, 0.7 + off * 0.45, l.label, col);
  }
  const edges: Edge[] = [];
  for (const [from, to] of Object.entries(ld.next)) {
    const a = index.get(Number(from)), b = to === null ? undefined : index.get(to);
    if (a !== undefined && b !== undefined) edges.push({ a: ground(a), b: ground(b), arrow: true });
  }
  // Doubly linked lists: the back links, offset a little so both directions show.
  for (const [from, to] of Object.entries(ld.prev ?? {})) {
    const a = index.get(Number(from)), b = to === null ? undefined : index.get(to);
    if (a !== undefined && b !== undefined) edges.push({ a: [a * 1.9, 0.35], b: [b * 1.9, 0.35], arrow: true, role: "pivot" });
  }
  return edges;
}

// --- Recursion (F3, screen 8b): the call stack as a tower of frames. ---

const FRAME = SHAPES.slab(3.2, 1.3, 0.22);
const FRAME_H = 0.3;

/** One slab per frame, the outermost call at the bottom; the running call (the top frame) in
 * the "running" family, waiting calls in the "waiting" family, as in the 2D tree and legend. */
function tower(sc: Scene, step: Step) {
  const frames = step.stack ?? [];
  sc.floor({ x0: -2, x1: 2, y0: -1.1, y1: 1.1 });
  frames.forEach((f, k) => {
    const top = k === frames.length - 1;
    sc.prism({
      x: 0,
      y: 0,
      z: k * (FRAME_H + 0.04),
      h: FRAME_H,
      ring: FRAME,
      fam: famOf(f.role ?? (top ? "key" : "pivot")),
      text: f.text,
      fs: 0.22,
      noShadow: k > 0,
      id: `frame-${f.id}`,
    });
    // Every frame's call on its left edge, so the frames under the top one still read.
    if (!top) {
      const [x, y] = P(-1.6, 0.65, k * (FRAME_H + 0.04) + FRAME_H / 2);
      sc.overlay(
        h("text", { x: x - 6, y: y + 4, "text-anchor": "end", "font-size": 11, "font-weight": 700, fill: sc.theme.ink, "font-family": "JetBrains Mono,ui-monospace,monospace" }, [], f.text),
      );
    }
  });
}

/** The kinds with an Iso builder. */
export const ISO_KINDS: readonly SceneKind[] = ["recursion", "array", "merge", "bars", "hanoi", "grid", "board", "tree", "graph", "heap", "list"];

export function isoScene({ step, scene, maxValue, theme, alt, noteText = (n) => n }: IsoArgs): SceneOutput {
  const sc = new Scene(theme);
  let edges: Edge[] | null = null;
  if (scene === "hanoi") hanoi(sc, step);
  else if (scene === "recursion") tower(sc, step);
  else if (scene === "grid" || scene === "board") cells(sc, step);
  else if (scene === "tree") edges = forest(sc, step, noteText);
  else if (scene === "heap") edges = heapTree(sc, step);
  else if (scene === "graph" && step.graph) edges = graph(sc, step, noteText);
  else if (scene === "list" && step.list) edges = list(sc, step, theme);
  else {
    row(sc, step, scene, maxValue);
    pointers(sc, step, theme);
  }
  const layers: VNode[] = layersOf(sc.build());
  // Node-link edges go between the floor and the bodies (defs, floor, edges, wires, bodies, top).
  if (edges) layers.splice(2, 0, floorEdges(theme, edges));
  return { layers, alt };
}

/** Screen position of a row's item in Iso (tests: the view flips without reordering). */
export const isoOfItem = (p: number): [number, number] => P(p * GAP, 0, 0);
