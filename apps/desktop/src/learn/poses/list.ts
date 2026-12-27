// Linked lists: nodes in a row, every link an arrow between two nodes. A link that skips or
// points back bows around the row. LRU's map lies in front as its own strip.
import type { Box, Edge, Piece, Pin, Pose, Tag } from "@katabox/stage/canvas";
import type { Item } from "../engine/types";
import { around, fitText, len, maxOf, roleCall, type SceneBuilder } from "./common";
import { paint } from "./families";
import { drawStrip, nameInFront, planStrip, stripAt, type StripData } from "./strip";

const LINK = 1.25;
/** How far a value stays from the side of its node. */
const CORNER = 0.24;

export const list: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx;
  const n = maxOf(steps.map((s) => s.list?.nodes.length ?? 0), 2);
  const text = (it: Item) => it.text ?? String(it.value);
  const chars = maxOf(steps.map((s) => maxOf((s.list?.nodes ?? []).map((x) => len(text(x))))), 1);
  const link = n > 5 ? 1.05 : LINK;
  // The value stands on the front face, whose corners are round: it keeps clear of both.
  const w = Math.max(1, chars * 0.6 * 0.46 + 2 * CORNER), pitch = w + link, fs = fitText(chars, w - 2 * CORNER + 0.1, 0.5);
  const table = (k: number): StripData | undefined => {
    const t = steps[k]!.table;
    return t && { label: t.label, cells: t.rows.map((r): Item => ({ id: r.key, value: r.value, text: `${r.key}\u2192${r.value}` })), roles: Object.fromEntries(t.rows.map((r, j) => [j, r.role ?? "idle"])) };
  };
  const strip = planStrip(steps.map((_, k) => table(k)), Math.max(6, n * pitch), false, true);
  const jumps = steps.some((s) => s.list?.nodes.some((x, k) => { const to = s.list!.next[x.id]; const j = s.list!.nodes.findIndex((y) => y.id === to); return j >= 0 && j !== k + 1; }));
  const front = 1.35 + (jumps ? 0.5 : 0);
  const right = (n - 1) * pitch + w / 2 + 0.5, lie = stripAt(strip, -w / 2, right, front);
  const parts: Box[] = [[-w / 2 - 0.2, right, -0.7 - (jumps ? 0.9 : 0), 0.7, 0, 1], ...lie.box];
  const box: Box = [-w / 2 - 0.2, right, -0.7 - (jumps ? 0.9 : 0), front + (strip ? strip.height : 0), 0, 1];
  const pose = (index: number): Pose => {
    const step = steps[index]!, l = step.list ?? { nodes: [], next: {}, labels: [] }, pieces: Record<string, Piece> = {}, edges: Edge[] = [], tags: Tag[] = [], active: [number, number][] = [];
    const at = new Map(l.nodes.map((x, k) => [x.id, k]));
    if (l.nodes.length === 0) pieces["empty"] = { x: 0, y: 0, w, h: 0.01, ghost: true, in: 0 };
    let call: Pose["call"] = null;
    l.nodes.forEach((x, k) => {
      const role = x.role ?? "idle", busy = role !== "idle" && role !== "out";
      pieces[`n${x.id}`] = { x: k * pitch, y: 0, z: role === "swap" || role === "compare" ? 0.22 : 0, fl: 0, w, d: 1, h: 0.62, r: 0.2, t: text(x), fs, ...paint(def, role) };
      if (busy) active.push([k * pitch, 0]);
      if (role === "swap" || (role === "compare" && !l.labels.some((q) => q.id === x.id))) call = roleCall(words, role, `n${x.id}`);
      const to = l.next[x.id], j = to === null || to === undefined ? undefined : at.get(to);
      if (j !== undefined) edges.push({ id: `e${x.id}`, a: `n${x.id}`, b: `n${to}`, arrow: true, f: role === "swap" ? "orange" : "slate", strong: role === "swap", ...(j === k + 1 ? (l.prev ? { bend: -0.2 } : {}) : { bend: j > k ? -(0.55 + 0.12 * (j - k)) : j === k ? -0.9 : 0.55 + 0.12 * (k - j) }) });
      else if (to === null) tags.push({ id: `end${x.id}`, x: k * pitch + w / 2 + 0.32, y: 0, z: 0.2, t: "\u2205", side: "center", size: 14, tone: "muted", weak: true });
      const back = l.prev?.[x.id];
      if (back !== undefined && back !== null && at.has(back)) edges.push({ id: `p${x.id}`, a: `n${x.id}`, b: `n${back}`, arrow: true, dash: true, f: "violet", bend: -0.2 });
    });
    const pins: Pin[] = l.labels.filter((q) => at.has(q.id)).map((q) => ({ id: q.label, x: at.get(q.id)! * pitch, y: 0.55, z: 0, t: q.label, c: q.tone === "pivot" ? "p" : q.tone === "key" ? "n" : q.tone }));
    for (const q of l.labels) if (at.has(q.id) && active.length === 0) active.push([at.get(q.id)! * pitch, 0]);
    const s = drawStrip(ctx, table(index), strip, "t", lie.x, front);
    // Above the map runs the list, so the map's name goes in front of it.
    return { pieces: { ...pieces, ...s.pieces }, edges, tags: [...tags, ...nameInFront(s.tags, strip, front)], pins, call, focus: around(active, 1.7) };
  };
  return { pose, shot: { box, parts, flat: "top", yaw: 45, room: [34, 0, strip ? 8 : 34, strip ? 44 : 0], text: { fs: Math.min(fs, strip?.fs ?? 1), at: "front" } } };
};
