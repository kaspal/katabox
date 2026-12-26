// Graphs: round nodes placed once (KataBox's own layout), rods between them with arrows and
// weights, notes under the nodes. The queue, stack or order lies in front; an adjacency
// list and a matrix stand to the right.
import type { Box, Callout, Edge, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { layoutGraph } from "../engine/graphLayout";
import type { GraphEdge, Role, Step } from "../engine/types";
import { FRONT, around, fitText, len, maxOf, roleCall, tray, type SceneBuilder, type SceneContext } from "./common";
import { familyOf, paint } from "./families";
import { drawStrip, planStrip } from "./strip";

/** Panel cells; the rows are further apart, as they draw together at an angle. */
const CELL = 0.82, LINE = 1.08;

/** Names what is happening at one node: the change if there is one, else the current node. */
function graphCall(ctx: SceneContext, step: Step): Callout | null {
  for (const role of ["swap", "key"] as Role[]) {
    const hit = step.graph!.nodes.filter((v) => v.role === role);
    // Parts that only stand for a group ("Component 2, 6, 10") say nothing about one node.
    if (/^(component|scc)_/.test(ctx.def.roleLabels?.[role] ?? "")) continue;
    if (hit.length === 1) return roleCall(ctx.words, role, `n${hit[0]!.id}`);
  }
  return null;
}

export const graph: SceneBuilder = (ctx) => {
  const scene = drawGraph(ctx), rows = ctx.steps.some((s) => s.slots || s.aux), panels = ctx.steps.some((s) => s.graph!.matrix || s.graph!.adjacency);
  // Rows below a graph leave the sides of a wide pane empty.
  return rows && !panels ? { ...scene, wide: () => drawGraph({ ...ctx, beside: true }) } : scene;
};

const drawGraph: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx, first = steps[0]!.graph!, n = first.n;
  const { pos, aspect } = layoutGraph(n, first.edges);
  const panels = steps.some((s) => s.graph!.matrix || s.graph!.adjacency);
  const notes = steps.some((s) => s.graph!.nodes.some((v) => v.note)), labelled = first.weighted || steps.some((s) => s.graph!.edges.some((e) => e.label));
  // The stage is wider than high, so the layout is stretched sideways up to a point.
  const ratio = Math.min(Math.max(aspect, ctx.beside ? 0.78 : first.weighted ? 0.68 : 0.55), panels ? 0.95 : first.weighted ? 0.92 : 0.8);
  let W = panels ? 4.2 : 6.4;
  const dist = (a: number, b: number) => Math.hypot((pos[a]!.x - pos[b]!.x) * W, (pos[a]!.y - pos[b]!.y) * W * ratio);
  let grow = 1;
  for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) grow = Math.max(grow, 1.6 / Math.max(0.2, dist(a, b)));
  for (const e of first.edges) if (e.u !== e.v) grow = Math.max(grow, (labelled ? 2.3 : 1.9) / Math.max(0.2, dist(e.u, e.v)));
  W *= Math.min(grow, panels ? 1.25 : 1.9);
  const H = W * ratio, place = (id: number): [number, number] => [(pos[id]!.x - 0.5) * W, (pos[id]!.y - 0.5) * H];
  const chars = maxOf(steps.map((s) => maxOf(s.graph!.nodes.map((v) => len(v.text ?? String(v.id))))), 1), fs = fitText(chars, 0.9, 0.5);

  const adj = maxOf(steps.map((s) => maxOf((s.graph!.adjacency ?? []).map((l) => l.length), -1)), -1), hasAdj = steps.some((s) => s.graph!.adjacency);
  const mat = maxOf(steps.map((s) => s.graph!.matrix?.cells.length ?? 0));
  const show = (v: number | null) => (v === null ? "\u221e" : String(v));
  const matChars = maxOf(steps.map((s) => maxOf((s.graph!.matrix?.cells ?? []).flat().map((v) => len(show(v))))), 1), mfs = fitText(matChars, CELL - 0.06, 0.46);
  const panelH = Math.max(mat, hasAdj ? n : 0) * LINE, py = -panelH / 2 + 0.5;
  const ax = W / 2 + 1.6, aw = Math.max(1, adj) * CELL, mx = ax + (hasAdj ? aw + 1.2 : 0);
  const right = panels ? mx + (mat ? mat * CELL : -1.2) : W / 2 + 0.6;
  const x0 = -W / 2 - 0.6, y0 = Math.min(-H / 2 - 0.6, panels ? py - 0.6 : 0), tall = Math.max(H / 2 + (notes ? 1.2 : 0.7), panels ? py + panelH + 0.1 : 0);
  const beside = !!ctx.beside, room = beside ? 4.4 : right - x0 - 0.2;
  const slots = planStrip(steps.map((s) => s.slots), room), aux = planStrip(steps.map((s) => s.aux), room);
  const rowsH = (slots ? slots.height + 0.15 : 0) + (aux?.height ?? 0), rowX = beside ? right + 0.7 : x0 + 0.12;
  const slotY = beside ? (y0 + tall - rowsH) / 2 : tall, auxY = slotY + (slots ? slots.height + 0.15 : 0);
  const box: Box = beside ? [x0, rowX + maxOf([slots, aux].map((p) => (p ? p.per * p.cell : 0))) + 0.2, Math.min(y0, slotY), Math.max(tall, slotY + rowsH), -0.2, 0.7] : [x0, right, y0, auxY + (aux?.height ?? 0), -0.2, 0.7];

  const edge = (e: GraphEdge, all: ReadonlySet<string>): Edge => {
    const role = e.role ?? "idle", busy = role !== "idle";
    const text = e.label ?? (first.weighted ? String(e.w) : undefined);
    return {
      id: `e${e.id}`, a: `n${e.u}`, b: `n${e.v}`, arrow: first.directed, f: busy && role !== "out" ? familyOf(def, role) : "slate",
      ...(role === "compare" ? { dash: true } : {}), ...(role === "out" ? { dash: true } : {}), ...(busy && role !== "out" ? { strong: true } : {}),
      ...(first.directed && all.has(`${e.v}>${e.u}`) ? { bend: 0.24 } : {}), ...(text !== undefined ? { t: text } : {}),
    };
  };

  const pose = (index: number): Pose => {
    const step = steps[index]!, g = step.graph!, pieces: Record<string, Piece> = {}, tags: Tag[] = [], active: [number, number][] = [];
    const all = new Set(g.edges.map((e) => `${e.u}>${e.v}`));
    for (const v of g.nodes) {
      const [x, y] = place(v.id), role = v.role ?? "idle", busy = role === "key" || role === "swap";
      pieces[`n${v.id}`] = { x, y, z: busy ? 0.16 : v.mark ? 0.1 : 0, fl: 0, w: 1, d: 1, r: 0.5, h: 0.5, t: v.text ?? String(v.id), lt: "top", fs, ...paint(def, def.id === "prim" && role === "out" ? "sorted" : role) };
      if (v.mark) pieces[`m${v.id}`] = { x, y, z: 0, w: 1.34, d: 1.34, r: 0.67, h: 0.1, f: role === "idle" ? "green" : familyOf(def, role), flat: true, fl: 0, in: 0 };
      if (v.note) tags.push({ id: `n${v.id}`, x, y: y + 0.5, z: 0, t: ctx.words.note(v.note), side: "below", gap: 3, loose: true, beside: 0.5, tone: "ink", bold: true, size: v.note === "\u221e" ? 17 : 12 });
      if (busy) active.push([x, y]);
    }
    for (const e of g.edges) if (e.role === "key" || e.role === "swap" || e.role === "compare") active.push(place(e.u), place(e.v));
    g.adjacency?.forEach((list, u) => {
      const y = py + u * LINE, hot = g.hotRow === u;
      pieces[`at${u}`] = { ...tray(ax - 0.5, ax + aw - 0.42, y, { d: LINE - 0.08, h: 0.16, z: -0.16, r: 0.2, fl: -0.16 }), ...(hot ? { f: "yellow" as const } : {}) };
      tags.push({ id: `a${u}`, x: ax - 0.6, y, z: 0, t: String(u), side: "left", gap: 3, bold: true, tone: hot ? "ink" : "muted", size: 12 });
      list.forEach((v, k) => {
        pieces[`a${u}_${k}`] = { x: ax + k * CELL, y, z: 0, w: 0.7, d: 0.82, r: 0.14, h: 0.16, t: String(v), lt: "top", fs: 0.46, f: hot ? "orange" : "sand", in: 0.5 };
      });
    });
    if (hasAdj && g.adjacency) tags.push({ id: "adj", x: ax - 0.5, y: py - 0.42, z: 0.12, t: words.row("adjacency"), side: "over", gap: mat ? 36 : 3, bold: true, size: 12 });
    const m = g.matrix;
    if (m) {
      const on = (list: readonly [number, number][] | undefined, r: number, c: number) => !!list?.some(([a, b]) => a === r && b === c);
      pieces["mt"] = { ...tray(mx - 0.5, mx + mat * CELL - 0.42, py + ((mat - 1) * LINE) / 2, { h: 0.16, z: -0.16, r: 0.2, fl: -0.16 }), d: mat * LINE + 0.02 };
      m.cells.forEach((row, r) => {
        tags.push({ id: `mr${r}`, x: mx - 0.6, y: py + r * LINE, z: 0, t: String(r), side: "left", gap: 3, size: 11 });
        tags.push({ id: `mc${r}`, x: mx + r * CELL, y: py - 0.42, z: 0.12, t: String(r), side: "above", gap: 2, size: 11 });
        row.forEach((v, c) => {
          const hot = on(m.hot, r, c), via = on(m.via, r, c);
          pieces[`m${r}_${c}`] = { x: mx + c * CELL, y: py + r * LINE, z: 0, w: CELL - 0.08, d: LINE - 0.1, r: 0.14, h: hot ? 0.2 : 0.12, t: show(v), lt: "top", fs: mfs, quiet: v === null || (v === 0 && !hot), f: hot ? "yellow" : via ? "orange" : "sand", ns: !hot };
        });
      });
      tags.push({ id: "mat", x: mx - 0.5, y: py - 0.42, z: 0.12, t: words.row(m.label), side: "over", gap: 18, bold: true, size: 12 });
    }
    const s1 = drawStrip(ctx, step.slots, slots, "s", rowX, slotY), s2 = drawStrip(ctx, step.aux, aux, "x", rowX, auxY);
    return {
      pieces: { ...pieces, ...s1.pieces, ...s2.pieces }, edges: g.edges.map((e) => edge(e, all)), tags: [...s1.tags, ...s2.tags, ...tags], pins: [...s1.pins, ...s2.pins],
      call: graphCall(ctx, step), focus: around(active, 1.6),
    };
  };
  const text = Math.min(fs, slots?.fs ?? 1, aux?.fs ?? 1, mat ? mfs : 1, hasAdj ? 0.46 : 1);
  return { pose, shot: { box, flat: "top", yaw: 0, pitch: FRONT, room: [hasAdj ? 54 : 36, 4, 8, 4], text: { fs: text, at: "top" }, floor: -0.2 } };
};
