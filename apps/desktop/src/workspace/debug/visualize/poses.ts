// The visualizer's drawings (ADR 0049): a model of one variable and what changed in it → a
// shot and a pose for the canvas stage. Pure. Maps and plain values stay text (`Views.tsx`).
//
// The data is the user's own, so nothing about its size is known: every drawing says how
// large it is (`Extent`), and `settle` keeps that size while the value only shrinks a little,
// so the camera stays calm from step to step. Ids come from the model's keys: a node that
// moved in a list or tree is the same piece, and glides.
import { boxesOf, fit, type Box, type Edge, type Piece, type Pin, type Pose, type Shot, type Tag } from "@katabox/stage/canvas";
import { layoutGraph as settleGraph } from "@/learn/engine/graphLayout";
import { FRONT, around, len, maxOf, tray, type Scene } from "@/learn/poses/common";
import { NO_CHANGES, type Changes } from "@/workspace/debug/visualize/diff";
import type { ArrayModel, GraphModel, GridModel, LinkedModel, Model, SetModel, TreeModel } from "@/workspace/debug/visualize/model";

export type DrawnModel = ArrayModel | SetModel | GridModel | LinkedModel | TreeModel | GraphModel;
export const isDrawn = (m: Model): m is DrawnModel => m.kind !== "map" && m.kind !== "scalar";

/** Values longer than this are cut on the drawing; the pointer shows all of it (`Views.tsx`). */
export const CLIP = 14;
export const clip = (text: string) => (len(text) > CLIP ? `${[...text].slice(0, CLIP - 1).join("")}…` : text);

/** Words on the drawing, in the reader's language. */
export type VizWords = { /** An index one past the last cell. */ end: string };
export type Extent = Record<string, number>;
export type VizScene = Scene & { extent: Extent; /** Full text of every cut value, by piece. */ full: Map<string, string> };

/** The size to draw at: the last one, unless the value outgrew it or fell below half of it. */
export function settle(last: Extent | undefined, now: Extent): Extent {
  if (!last) return now;
  const keys = Object.keys(now);
  if (keys.some((k) => !(k in last) || Math.abs(now[k]!) < Math.abs(last[k]!) * 0.5 - 1)) return now;
  return Object.fromEntries(keys.map((k) => [k, Math.max(last[k]!, now[k]!)]));
}

const FS = 0.46;
const widthFor = (chars: number, least = 0.92) => Math.max(least, chars * 0.6 * FS + 0.3);
const charsOf = (texts: Iterable<string>) => maxOf([...texts].map((t) => len(clip(t))), 1);
/** What changed is orange, lifted, and stands on a plate wider than itself. */
const UP = 0.2;
const RING: Partial<Piece> = { z: 0, h: 0.08, f: "orange", flat: true, fl: 0, ns: true, in: 0 };
const mark = (moved: boolean) => (moved ? " •" : "");

type Draft = { pieces: Record<string, Piece>; full: Map<string, string> };
const draft = (): Draft => ({ pieces: {}, full: new Map() });
function put(d: Draft, id: string, text: string, p: Piece) {
  const t = clip(text);
  d.pieces[id] = { ...p, t };
  if (t !== text) d.full.set(id, text);
}
type Point = readonly [number, number];
/** What to keep in view: what changed, else what a pointer is at, else the start. */
const focusOn = (changed: readonly Point[], pointed: readonly Point[], start: Point, margin: number) =>
  around(changed.length ? changed : pointed.length ? pointed : [start], margin);

const STRAIGHT = { yaw: 0, pitch: FRONT };
/** A row is seen from a corner, as in Learn, with its values on the front. A long one lies
 * better straight in front of the reader; its values are then on top, where they stay large. */
const either = (shot: Omit<Shot, "yaw" | "text" | "flat">, pose: Pose): Scene => {
  const low = Object.fromEntries(Object.entries(pose.pieces).map(([id, p]) => [id, p.t === undefined ? p : { ...p, h: 0.36, lt: "top" as const }]));
  return {
    ...scene({ ...shot, flat: "top", yaw: 45, text: { fs: FS, at: "front" } }, pose),
    wide: () => scene({ ...shot, flat: "top", ...STRAIGHT, text: { fs: FS, at: "top" } }, { ...pose, pieces: low }),
  };
};
const scene = (shot: Shot, pose: Pose): Scene => ({ shot, pose: () => pose });
/** Room below a row for a stack of pointer names. */
const under = (deep: number) => 20 + deep * 25;

const stacks = (at: Iterable<number | string>) => {
  const n = new Map<number | string, number>();
  for (const k of at) n.set(k, (n.get(k) ?? 0) + 1);
  return maxOf(n.values());
};

type Built = { extent: Extent; draw: (e: Extent, kmax: number) => { scene: Scene; full: Map<string, string> } };

function array(m: ArrayModel, ch: Changes, words: VizWords): Built {
  const slots = m.cells.length + (m.pointers.some((p) => p.index >= m.cells.length) ? 1 : 0);
  return {
    extent: { n: Math.max(1, slots), chars: charsOf(m.cells.map((c) => c.text)), deep: stacks(m.pointers.map((p) => p.index)) },
    draw: (e, kmax) => {
      const w = widthFor(e.chars!), s = w + 0.24, d = draft(), tags: Tag[] = [], changed: Point[] = [];
      const n = m.cells.length, right = (e.n! - 1) * s;
      d.pieces["tray"] = tray(-w / 2 - 0.25, Math.max(0, n - 1) * s + w / 2 + 0.25, 0);
      if (n === 0) d.pieces["gap0"] = { x: 0, y: 0, w, d: 0.92, h: 0.01, ghost: true, in: 0 };
      m.cells.forEach((c, k) => {
        const on = ch.cells.has(String(k));
        put(d, `c${k}`, c.text, { x: k * s, y: 0, z: on ? UP : 0, fl: 0, w, d: 0.92, h: 0.7, fs: FS, f: on ? "orange" : "sand" });
        if (on) {
          d.pieces[`r${k}`] = { ...RING, x: k * s, y: 0, w: w + 0.2, d: 1.16, r: 0.2 };
          changed.push([k * s, 0]);
        }
        tags.push({ id: `i${k}`, x: k * s, y: 0.68, z: -0.17, t: String(k), side: "edge", weak: true, size: 11 });
      });
      const at = (p: number) => Math.min(p, n) * s;
      const pins: Pin[] = m.pointers.map((p) => ({ id: p.name, x: at(p.index), y: 0.68, z: 0, t: `${p.name}${p.index >= n ? ` (${words.end})` : ""}${mark(ch.pointers.has(p.name))}`, c: "n" }));
      const pose: Pose = { pieces: d.pieces, tags, pins, focus: focusOn(changed, m.pointers.map((p) => [at(p.index), 0] as const), [0, 0], w + 0.6) };
      const box: Box = [-w / 2 - 0.25, right + w / 2 + 0.25, -0.7, 0.7, -0.34, 0.95];
      return { full: d.full, scene: either({ box, room: [8, 6, under(e.deep!), 6], floor: -0.34, kmax }, pose) };
    },
  };
}

function set(m: SetModel, ch: Changes): Built {
  return {
    extent: { n: Math.max(1, m.cells.length), chars: charsOf(m.cells.map((c) => c.text)) },
    draw: (e, kmax) => {
      const w = widthFor(e.chars!), s = w + 0.36, line = 1.3, d = draft(), changed: Point[] = [];
      // Loose blocks, no tray and no numbers: a set has no order. Many wrap onto more lines.
      const per = Math.max(1, Math.min(e.n!, Math.ceil(Math.max(12 / s, Math.sqrt((e.n! * 7 * line) / s)))));
      const at = (k: number): Point => [(k % per) * s, Math.floor(k / per) * line];
      if (m.cells.length === 0) d.pieces["gap0"] = { x: 0, y: 0, w, d: 0.92, h: 0.01, ghost: true, in: 0 };
      const seen = new Map<string, number>();
      m.cells.forEach((c, k) => {
        const [x, y] = at(k), on = ch.cells.has(String(k)), again = seen.get(c.text) ?? 0, id = `s${again}:${c.text}`;
        seen.set(c.text, again + 1);
        put(d, id, c.text, { x, y, z: on ? UP : 0, fl: 0, w, d: 0.92, h: 0.34, r: 0.3, lt: "top", fs: FS, f: on ? "orange" : "sand" });
        if (!on) return;
        d.pieces[`r${id}`] = { ...RING, x, y, w: w + 0.24, d: 1.16, r: 0.36 };
        changed.push([x, y]);
      });
      const [, y1] = at(e.n! - 1);
      return { full: d.full, scene: scene({ box: [-w / 2 - 0.15, (per - 1) * s + w / 2 + 0.15, -0.62, y1 + 0.62, 0, 0.6], flat: "top", ...STRAIGHT, room: [6, 6, 6, 6], text: { fs: FS, at: "top" }, kmax }, { pieces: d.pieces, focus: focusOn(changed, [], [0, 0], w + 0.6) }) };
    },
  };
}

const TALL = 14;
/** A grid too tall for names at its edge: the card says them above the drawing. */
export const namesOutside = (m: DrawnModel) => m.kind === "grid" && m.rows.length > TALL;
function grid(m: GridModel, ch: Changes): Built {
  return {
    extent: { rows: Math.max(1, m.rows.length), cols: Math.max(1, m.cols), chars: charsOf(m.rows.flat().map((c) => c.text)), deep: stacks(m.pointers.map((p) => p.c)) },
    draw: (e, kmax) => {
      const w = widthFor(e.chars!, 0.86), s = w + 0.2, line = 1.08, d = draft(), tags: Tag[] = [], changed: Point[] = [], pointed: Point[] = [], named = !namesOutside(m);
      const cols = maxOf(m.rows.map((r) => r.length), 1), pins: Pin[] = [];
      d.pieces["tray"] = { ...tray(-w / 2 - 0.2, (cols - 1) * s + w / 2 + 0.2, ((m.rows.length - 1) * line) / 2, { h: 0.2, z: -0.2, fl: -0.2 }), d: m.rows.length * line + 0.3 };
      const here = new Set(m.pointers.map((p) => `${p.r},${p.c}`));
      m.rows.forEach((row, r) => {
        tags.push({ id: `r${r}`, x: -w / 2 - 0.3, y: r * line, z: 0, t: String(r), side: "left", gap: 3, size: 11 });
        // Rows can be uneven; an empty one shows its place.
        if (row.length === 0) d.pieces[`gap${r}`] = { x: 0, y: r * line, w, d: 0.86, h: 0.01, ghost: true, in: 0 };
        row.forEach((c, k) => {
          const on = ch.cells.has(`${r},${k}`), at = here.has(`${r},${k}`), x = k * s, y = r * line;
          put(d, `c${r}_${k}`, c.text, { x, y, z: on ? 0.12 : at ? 0.06 : 0, fl: 0, w, d: 0.88, h: 0.2, r: 0.14, lt: "top", fs: FS, f: on ? "orange" : at ? "blue" : "sand", ns: !on && !at });
          if (on || at) d.pieces[`p${r}_${k}`] = { ...RING, f: at ? "blue" : "orange", x, y, h: 0.05, w: w + 0.18, d: line, r: 0.2 };
          if (on) changed.push([x, y]);
          if (at) pointed.push([x, y]);
        });
      });
      for (let k = 0; k < cols; k++) tags.push({ id: `c${k}`, x: k * s, y: -0.6, z: 0, t: String(k), side: "above", gap: 2, size: 11, weak: here.size > 0 });
      // Names stand at the edge, in line with the cell: on it they would cover the values. A
      // tall grid has no edge in view, so there only the text over the drawing names it.
      if (named) for (const p of m.pointers) pins.push({ id: p.name, x: p.c * s, y: (m.rows.length - 0.5) * line + 0.12, z: -0.2, t: `${p.name}${mark(ch.pointers.has(p.name))}`, c: "n" });
      const box: Box = [-w / 2 - 0.2, (e.cols! - 1) * s + w / 2 + 0.2, -0.64, (e.rows! - 1) * line + 0.7, -0.2, 0.4];
      const digits = String(e.rows! - 1).length;
      return { full: d.full, scene: scene({ box, flat: "top", ...STRAIGHT, room: [22, 6, e.deep && named ? under(e.deep) : 6, 12 + digits * 8], text: { fs: FS, at: "top" }, floor: -0.2, kmax }, { pieces: d.pieces, tags, pins, focus: focusOn(changed, pointed, [0, 0], w + 0.6) }) };
    },
  };
}

function linked(m: LinkedModel, ch: Changes): Built {
  return {
    extent: { n: Math.max(1, m.nodes.length), chars: charsOf(m.nodes.map((n) => n.text)), deep: maxOf(m.nodes.map((n) => n.labels.length)), loop: m.cycleTo === null ? 0 : 1 },
    draw: (e, kmax) => {
      const w = widthFor(e.chars!, 1), s = w + 1.05, d = draft(), tags: Tag[] = [], edges: Edge[] = [], pins: Pin[] = [], changed: Point[] = [], pointed: Point[] = [];
      const n = m.nodes.length;
      if (n === 0) d.pieces["gap0"] = { x: 0, y: 0, w, d: 1, h: 0.01, ghost: true, in: 0 };
      m.nodes.forEach((node, k) => {
        const x = k * s, on = ch.nodes.has(node.key), id = `n${node.key}`;
        put(d, id, node.text, { x, y: 0, z: on ? UP : 0, fl: 0, w, d: 1, h: 0.62, r: 0.2, fs: FS, f: on ? "orange" : "sand" });
        if (on) {
          d.pieces[`r${node.key}`] = { ...RING, x, y: 0, w: w + 0.28, d: 1.28, r: 0.3 };
          changed.push([x, 0]);
        }
        const to = k + 1 < n ? k + 1 : m.cycleTo;
        if (to !== null) edges.push({ id: `e${node.key}`, a: id, b: `n${m.nodes[to]!.key}`, arrow: true, f: on ? "orange" : "slate", ...(to === k + 1 ? {} : { dash: true, bend: to === k ? -0.9 : loopBend(k - to) }) });
        for (const l of node.labels) pins.push({ id: l, x, y: 0.62, z: 0, t: `${l}${mark(ch.pointers.has(l))}`, c: "n" });
        if (node.labels.length) pointed.push([x, 0]);
      });
      if (m.cycleTo === null) tags.push({ id: "end", x: Math.max(0, n - 1) * s + w / 2 + 0.3, y: 0, z: 0.2, t: m.more ? "…" : "null", side: "right", gap: 2, size: 12, tone: "muted" });
      const back = e.loop ? 1.5 : 0;
      return {
        full: d.full,
        scene: either({ box: [-w / 2 - 0.15, (e.n! - 1) * s + w / 2 + 0.3, -0.65 - back, 0.65, 0, 0.9], room: [8, e.loop ? 6 : 46, under(e.deep!), 6], kmax }, { pieces: d.pieces, edges, tags, pins, focus: focusOn(changed, pointed, [0, 0], w + 0.8) }),
      };
    },
  };
}
/** The way back of a cycle: behind the row, never farther than its room. */
const loopBend = (steps: number) => Math.min(0.95, 0.55 + 0.12 * steps);

/** Tidy binary tree: x in columns with the root at 0, a lone child stays on its own side. */
export function placeTree(m: TreeModel): number[] {
  const x = m.nodes.map(() => 0), shift = m.nodes.map(() => 0);
  // Outline of every subtree by level, relative to its root. Children come after their
  // parent (breadth first), so going backwards sees them first.
  const left: number[][] = [], right: number[][] = [];
  const moved = (outline: number[], by: number) => outline.map((v) => v + by);
  for (let i = m.nodes.length - 1; i >= 0; i--) {
    const { left: a, right: b } = m.nodes[i]!;
    if (a !== null && b !== null) {
      let apart = 1;
      for (let k = 0; k < Math.min(right[a]!.length, left[b]!.length); k++) apart = Math.max(apart, right[a]![k]! - left[b]![k]! + 1);
      shift[a] = -apart / 2;
      shift[b] = apart / 2;
      const la = moved(left[a]!, -apart / 2), ra = moved(right[a]!, -apart / 2), lb = moved(left[b]!, apart / 2), rb = moved(right[b]!, apart / 2);
      left[i] = [0, ...la, ...lb.slice(la.length)];
      right[i] = [0, ...rb, ...ra.slice(rb.length)];
    } else {
      const c = a ?? b, by = a !== null ? -0.5 : 0.5;
      if (c !== null) shift[c] = by;
      left[i] = c === null ? [0] : [0, ...moved(left[c]!, by)];
      right[i] = c === null ? [0] : [0, ...moved(right[c]!, by)];
    }
  }
  m.nodes.forEach((n, i) => {
    for (const c of [n.left, n.right]) if (c !== null) x[c] = x[i]! + shift[c]!;
  });
  return x;
}

function tree(m: TreeModel, ch: Changes): Built {
  const cols = placeTree(m);
  return {
    extent: { left: Math.max(1, ...cols.map((x) => -x)), right: Math.max(1, ...cols), depth: maxOf(m.nodes.map((n) => n.depth)), chars: charsOf(m.nodes.map((n) => n.text)), deep: maxOf(m.nodes.map((n) => (n.labels.length ? 1 : 0))) },
    draw: (e, kmax) => {
      const w = widthFor(e.chars!, 1), col = Math.max(w + 0.3, Math.min(w + 1.1, 9 / (e.left! + e.right! + 1))), level = 1.75 + (e.deep ? 0.3 : 0) + (m.heap ? 0.15 : 0), wide = w > 1.05;
      const d = draft(), tags: Tag[] = [], edges: Edge[] = [], changed: Point[] = [], pointed: Point[] = [];
      if (m.nodes.length === 0) d.pieces["gap0"] = { x: 0, y: 0, w: 1, d: 1, r: 0.5, h: 0.01, ghost: true, in: 0 };
      m.nodes.forEach((n, i) => {
        const x = cols[i]! * col, y = n.depth * level, on = ch.nodes.has(n.key), id = `n${n.key}`;
        put(d, id, n.text, { x, y, z: on ? 0.16 : 0, fl: 0, w, d: 1, r: wide ? 0.3 : 0.5, h: 0.44, lt: "top", fs: FS, in: 1.2, f: on ? "orange" : "sand" });
        if (on) {
          d.pieces[`r${n.key}`] = { ...RING, x, y, w: w + 0.32, d: 1.32, r: wide ? 0.44 : 0.66, h: 0.1 };
          changed.push([x, y]);
        }
        for (const c of [n.left, n.right]) if (c !== null) edges.push({ id: `e${m.nodes[c]!.key}`, a: id, b: `n${m.nodes[c]!.key}`, f: "slate" });
        if (m.heap) tags.push({ id: `i${n.key}`, x, y: y + 0.5, z: 0, t: String(i), side: "below", gap: 2, size: 11, loose: true, beside: w / 2 });
        if (n.labels.length === 0) return;
        tags.push({ id: `l${n.key}`, x, y: y + 0.5, z: 0, t: n.labels.map((l) => l + mark(ch.pointers.has(l))).join(", "), side: "below", gap: 3, size: 12, bold: true, tone: "n", chip: true, loose: true, beside: w / 2 });
        pointed.push([x, y]);
      });
      const box: Box = [-e.left! * col - w / 2 - 0.2, e.right! * col + w / 2 + 0.2, -0.7, e.depth! * level + 0.7 + (e.deep || m.heap ? 0.5 : 0), 0, 0.7];
      return { full: d.full, scene: scene({ box, flat: "top", yaw: 0, room: [6, 6, 8, 6], text: { fs: FS, at: "top" }, kmax }, { pieces: d.pieces, edges, tags, focus: focusOn(changed, pointed, [0, 0], w + 0.9) }) };
    },
  };
}

function graph(m: GraphModel, ch: Changes): Built {
  const n = m.nodes.length, chars = charsOf(m.nodes), w = widthFor(chars, 1);
  const { pos, aspect } = settleGraph(n, m.edges.map((e) => ({ u: e.a, v: e.b })));
  const text = (e: GraphModel["edges"][number]) => [e.weight === undefined ? "" : clip(e.weight), e.count > 1 ? `×${e.count}` : ""].filter(Boolean).join(" ");
  const longest = maxOf(m.edges.map((e) => len(text(e))));
  // Wider than high, like the pane; then as large as its closest nodes and edges ask for.
  const ratio = Math.min(Math.max(aspect, 0.45), 0.85);
  let W = 6;
  const apart = (a: number, b: number) => Math.max(0.05, Math.hypot(((pos[a]!.x - pos[b]!.x) * W) / (w + 0.45), ((pos[a]!.y - pos[b]!.y) * W * ratio) / 1.6));
  let grow = 0.4;
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) grow = Math.max(grow, 1 / apart(a, b));
  // An edge needs room for its arrow, and for its text.
  for (const e of m.edges) if (e.a !== e.b) grow = Math.max(grow, (longest ? 1.6 + longest * 0.09 : 1.4) / apart(e.a, e.b));
  W *= Math.min(grow, 6);
  return {
    extent: { w: W, h: W * ratio, chars, loops: m.edges.some((e) => e.a === e.b) ? 1 : 0 },
    draw: (e, kmax) => {
      const d = draft(), tags: Tag[] = [], changed: Point[] = [], place = (i: number): Point => [(pos[i]!.x - 0.5) * W, (pos[i]!.y - 0.5) * W * ratio];
      if (n === 0) d.pieces["gap0"] = { x: 0, y: 0, w: 1, d: 1, r: 0.5, h: 0.01, ghost: true, in: 0 };
      m.nodes.forEach((t, i) => {
        const [x, y] = place(i);
        put(d, `n${t}`, t, { x, y, z: 0, w, d: 1, r: w > 1.05 ? 0.3 : 0.5, h: 0.44, lt: "top", fs: FS, f: "sand" });
      });
      // Every edge both ways: an undirected graph, plain lines. Else arrows say the way, and
      // a pair of opposite ones is drawn as two.
      const plain = m.edges.length > 0 && m.edges.every((x) => x.both || x.a === x.b), edges: Edge[] = [];
      for (const x of m.edges) {
        const key = `${m.nodes[x.a]}-${m.nodes[x.b]}`, on = ch.edges.has(key), t = text(x), a = `n${m.nodes[x.a]}`, b = `n${m.nodes[x.b]}`;
        if (on) changed.push(place(x.a), place(x.b));
        if (x.a === x.b) {
          const [px, py] = place(x.a);
          tags.push({ id: `o${key}`, x: px, y: py - 0.5, z: 0.4, t: `↺${t ? ` ${t}` : ""}${mark(on)}`, side: "above", gap: 1, size: 13, bold: true, tone: on ? "j" : "ink", loose: true });
          continue;
        }
        const look: Partial<Edge> = on ? { f: "orange", strong: true, dash: true } : { f: "slate" };
        edges.push({ id: `e${key}`, a, b, ...look, ...(t ? { t: t + mark(on) } : {}), ...(plain ? {} : { arrow: true }), ...(x.both && !plain ? { bend: 0.24 } : {}) });
        if (x.both && !plain) edges.push({ id: `f${key}`, a: b, b: a, arrow: true, bend: 0.24, ...look });
      }
      const box: Box = [-e.w! / 2 - w / 2 - 0.1, e.w! / 2 + w / 2 + 0.1, -e.h! / 2 - 0.62, e.h! / 2 + 0.62, 0, 0.6];
      return { full: d.full, scene: scene({ box, flat: "top", ...STRAIGHT, room: [e.loops ? 22 : 6, 6, 8, 6], text: { fs: FS, at: "top" }, kmax }, { pieces: d.pieces, edges, tags, focus: focusOn(changed, [], n ? place(0) : [0, 0], w + 0.8) }) };
    },
  };
}

function built(m: DrawnModel, ch: Changes, words: VizWords): Built {
  switch (m.kind) {
    case "array": return array(m, ch, words);
    case "set": return set(m, ch);
    case "grid": return grid(m, ch);
    case "linked": return linked(m, ch);
    case "tree": return tree(m, ch);
    case "graph": return graph(m, ch);
  }
}

/** The drawing of one variable at one step. `last` is the extent it was drawn at before. */
export function vizScene(m: DrawnModel, words: VizWords, changes: Changes = NO_CHANGES, last?: Extent, kmax = 46): VizScene {
  const b = built(m, changes, words), extent = settle(last, b.extent), { scene: s, full } = b.draw(extent, kmax);
  return { ...s, extent, full };
}

/** A row seen from a corner may ask for this height; a longer one lies straight. */
const TURNED_MOST = 320;
const PAD = 14;
export const VIZ_PAD: [number, number, number, number] = [PAD, PAD, PAD, PAD];
/** How high a drawing wants its pane to be at this width: its height at the size its width
 * allows, in the view that needs more (switching the view moves nothing). */
export function heightFor(s: Scene, width: number, least: number, most: number): number {
  const need = (shot: Shot, v: number) => {
    const cam = fit(shot, boxesOf(shot), undefined, { w: width, h: 20_000, pad: VIZ_PAD }, v);
    let y0 = Infinity, y1 = -Infinity;
    for (const b of boxesOf(shot)) for (let q = 0; q < 8; q++) {
      const y = cam.project(b[q & 1]!, b[2 + ((q >> 1) & 1)]!, b[4 + ((q >> 2) & 1)]!)[1];
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    return y1 - y0 + shot.room[0] + shot.room[2] + PAD * 2 + 4;
  };
  const flat = Math.max(need(s.shot, 0), need(s.shot, 1)), other = s.wide?.();
  // Straight in front is enough where the turned row would ask for much of the pane.
  const want = other && flat > Math.min(most, TURNED_MOST) ? Math.max(need(other.shot, 0), need(other.shot, 1)) : flat;
  return Math.round(Math.min(most, Math.max(least, want)));
}
