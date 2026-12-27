// Trees and forests: round nodes on their levels, rods between them, notes under nodes.
import { layoutForest } from "../engine/layout";
import type { ForestNode, Step } from "../engine/types";
import type { Box, Callout, Edge, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { KMAX, around, fitText, len, maxOf, relation, roleCall, type SceneBuilder, type SceneContext } from "./common";
import { paint } from "./families";
import { drawStrip, planStrip } from "./strip";

const LEVEL = 1.75;

/** What the current node is being asked: "65 > 50", or the name of its role. */
function treeCall(ctx: SceneContext, step: Step, nodes: readonly ForestNode[]): Callout | null {
  const p = step.narration.params ?? {};
  const at = nodes.find((n) => n.role === "compare") ?? nodes.find((n) => n.role === "key") ?? nodes.find((n) => n.role === "swap") ?? (nodes.filter((n) => n.role === "sorted").length === 1 ? nodes.find((n) => n.role === "sorted") : undefined);
  if (!at?.role) return null;
  // Counting a prefix ends on a node where no word needs to end.
  if (step.narration.key === "trie.count_only") return null;
  // A jump up the tree marks where it came from; "halfway" is a word for the table only.
  if (step.narration.key === "lca-binary-lifting.lift") return null;
  if (at.role === "compare" && typeof p["value"] === "number" && typeof p["at"] === "number" && String(p["at"]) === at.text) return { at: `n${at.id}`, t: relation(p["value"], p["at"]) };
  // Several nodes with the role: the name would be tied to only one of them.
  return nodes.filter((n) => n.role === at.role).length > 1 ? null : roleCall(ctx.words, at.role, `n${at.id}`);
}

export const tree: SceneBuilder = (ctx) => {
  const scene = drawTree(ctx);
  // Rows below a tree leave the sides of a wide pane empty.
  return ctx.steps.some((s) => s.slots || s.aux) ? { ...scene, wide: () => drawTree({ ...ctx, beside: true }) } : scene;
};

const drawTree: SceneBuilder = (ctx) => {
  const { steps } = ctx;
  const forests = steps.map((s) => s.forest ?? []);
  const plans = forests.map((f) => layoutForest(f));
  const chars = maxOf(forests.map((f) => maxOf(f.map((n) => len(n.text)))), 1);
  const wide = chars > 3;
  const fs = wide ? 0.44 : fitText(chars, 0.9, 0.46);
  const nodeW = (n: ForestNode) => (wide ? Math.max(1, len(n.text) * 0.6 * fs + 0.42) : 1);
  const noted = forests.some((f) => f.some((n) => n.note));
  // Dashed links run between the nodes: a note gets its own ground, so it stays readable.
  const crossed = noted && steps.some((s) => s.links?.length);
  const cols = maxOf(plans.map((p) => p.width), 1), depth = maxOf(plans.map((p) => p.depth));
  // Small trees spread out; wide ones stay as tight as their nodes allow.
  const col = Math.max(wide ? chars * 0.6 * fs * 0.72 + 0.5 : noted ? 1.22 : 1.12, Math.min(2.9, 6.6 / Math.max(1, cols - 1)));
  const level = noted ? LEVEL + 0.15 : LEVEL;
  const half = Math.max(((cols - 1) * col) / 2 + (wide ? 1 : 0.62), 2.4);
  const beside = !!ctx.beside, room = beside ? 6.2 : half * 2;
  const slots = planStrip(steps.map((s) => s.slots), room + (beside ? 0 : 0.4)), aux = planStrip(steps.map((s) => s.aux), room);
  const own = depth * level + (noted ? 1.05 : 0.65), rows = (slots?.height ?? 0) + (aux?.height ?? 0);
  const treeEnd = own + (slots || aux ? (noted ? 0.45 : 0.55) : 0);
  const slotY = beside ? Math.max(-0.65, (own - 0.65 - rows) / 2) : treeEnd, auxY = slotY + (slots?.height ?? 0);
  const end = beside ? Math.max(own, slotY + rows) : slotY + rows, rowX = beside ? half + 0.7 : -half + 0.12;
  const right = beside ? rowX + maxOf([slots, aux].map((p) => (p ? p.per * p.cell : 0))) + 0.2 : half;
  const placeIn = (index: number, id: number): [number, number] => {
    const plan = plans[index]!, p = plan.at.get(id)!;
    return [(p.x - (plan.width - 1) / 2) * col, p.depth * level];
  };
  /** The value on its way down and where it is carried: above the node it is compared with,
   * on the side away from the parent, so it never covers the parent's value. */
  const carried = steps.map((step, index): { value: number; x: number; y: number } | null => {
    const p = step.narration.params ?? {}, near = forests[index]!.find((n) => n.role === "compare");
    if (!near || typeof p["value"] !== "number" || typeof p["at"] !== "number" || p["value"] === p["at"] || String(p["at"]) !== near.text) return null;
    const [x, y] = placeIn(index, near.id), parent = near.parent !== null && plans[index]!.at.has(near.parent) ? placeIn(index, near.parent) : null;
    return { value: p["value"], x: x + (parent && parent[0] > x ? -0.74 : 0.74), y: y - 0.36 };
  });
  const xs = carried.flatMap((c) => (c ? [c.x] : []));
  const box: Box = [Math.min(-half, ...xs.map((x) => x - 0.5)), Math.max(right, ...xs.map((x) => x + 0.5)), -0.65, end, 0, xs.length ? 1.05 : 0.7];

  /** The node a value will become, a few steps from now: it travels as that node. */
  const future = (index: number, value: number): number | null => {
    for (let k = index + 1; k < Math.min(steps.length, index + 12); k++) {
      const n = forests[k]!.find((q) => q.text === String(value) && !forests[index]!.some((o) => o.id === q.id));
      if (n) return n.id;
      if (steps[k]!.narration.params?.["value"] !== value) return null;
    }
    return null;
  };

  const pose = (index: number): Pose => {
    const step = steps[index]!, nodes = forests[index]!;
    const pieces: Record<string, Piece> = {}, tags: Tag[] = [], edges: Edge[] = [];
    const active: [number, number][] = [];
    const has = new Set(nodes.map((n) => n.id));
    const place = (id: number) => placeIn(index, id);
    if (nodes.length === 0) pieces["empty"] = { x: 0, y: 0, w: 1, d: 1, r: 0.5, h: 0.01, ghost: true, in: 0 };
    for (const n of nodes) {
      const [x, y] = place(n.id), w = nodeW(n);
      const role = n.role ?? "idle";
      pieces[`n${n.id}`] = { x, y, z: n.mark ? 0.1 : 0, fl: 0, w, d: 1, r: wide ? 0.26 : 0.5, h: 0.5, t: n.text, lt: "top", fs, in: 1.4, ...paint(ctx.def, step.narration.key === "trie.count_only" && n.role === "sorted" ? "key" : n.role) };
      if (n.mark) pieces[`m${n.id}`] = { x, y, z: 0, w: w + 0.32, d: 1.32, r: wide ? 0.4 : 0.66, h: 0.1, f: "green", flat: true, fl: 0, in: 0 };
      if (role !== "idle" && role !== "out" && role !== "sorted" && !(ctx.def.id === "red-black-insert" && role === "pivot")) active.push([x, y]);
      // The size of a set stands above its root, where no edge leaves.
      if (n.note && ctx.def.id === "union-find") tags.push({ id: `n${n.id}`, x, y: y - 0.4, z: 0.5, t: n.note, side: "above", gap: 1, loose: true, tone: "ink", size: 11.5, bold: true });
      else if (n.note) tags.push({ id: `n${n.id}`, x, y: y + 0.5, z: 0, t: ctx.words.note(n.note), side: "below", gap: 3, loose: true, beside: w / 2, tone: "ink", size: 11.5, bold: true, ...(crossed ? { chip: true } : {}) });
      if (n.parent !== null && has.has(n.parent))
        edges.push({ id: `e${n.id}`, a: `n${n.parent}`, b: `n${n.id}`, f: role === "compare" || role === "swap" ? "orange" : "slate", ...(n.edge ? { t: n.edge } : {}) });
    }
    // Trie nodes print the letter on the node itself, so the edge does not repeat it.
    step.links?.forEach((l) => {
      if (has.has(l.from) && has.has(l.to)) edges.push({ id: `l${l.from}`, a: `n${l.from}`, b: `n${l.to}`, f: "orange", dash: true, bend: 0.32, arrow: true });
    });
    // The value on its way down, next to the node it is compared with.
    const token = carried[index];
    if (token) {
      const to = future(index, token.value);
      pieces[to === null ? "token" : `n${to}`] = { x: token.x, y: token.y, z: 0.62, fl: 0, w: 0.88, d: 0.88, r: 0.44, h: 0.4, t: String(token.value), lt: "top", fs, f: "yellow", hop: 0.4, in: 0.8 };
    }
    const s1 = drawStrip(ctx, step.slots, slots, "s", rowX, slotY), s2 = drawStrip(ctx, step.aux, aux, "x", rowX, auxY);
    // Active nodes too far apart for one screen: the one with the callout wins.
    const call = treeCall(ctx, step, nodes), ys = active.map((q) => q[1]), called = call && pieces[call.at];
    const focus = called && Math.max(...ys) - Math.min(...ys) > 5 ? around([[called.x, called.y]], 2.5) : around(active, 1.6);
    return {
      pieces: { ...pieces, ...s1.pieces, ...s2.pieces }, edges, tags: [...s1.tags, ...s2.tags, ...tags], pins: [...s1.pins, ...s2.pins],
      call, focus,
    };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, room: [34, 4, 8, 4], text: { fs: Math.min(fs, slots?.fs ?? 1, aux?.fs ?? 1), at: "top" }, kmax: KMAX } };
};
