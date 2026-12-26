// Recursion: the array on top, the tree of calls under it (a call sits over the range it
// works on) and the call stack beside it, newest frame on top. The stack is always the
// path from the root to the running call, in the same colours.
import type { Box, Callout, Edge, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { FRONT, around, fitText, len, maxOf, roleCall, tray, type SceneBuilder } from "./common";
import { paint } from "./families";
import { textOf } from "./row";

const LEVEL = 1.75, FRAME = 1.12;

export const recursion: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx;
  const cols = maxOf(steps.map((s) => s.treeSize?.columns ?? 1), 1), depth = maxOf(steps.map((s) => s.treeSize?.depth ?? 0));
  const n = maxOf(steps.map((s) => s.items.length), 0);
  const chars = maxOf(steps.map((s) => maxOf((s.tree ?? []).map((q) => len(q.text)))), 1), fs = 0.46;
  const nodeW = (t: string) => Math.max(1, len(t) * 0.6 * fs + 0.4), col = Math.max(1.22, chars * 0.6 * fs * 0.6 + 0.62);
  const left = ((cols - 1) * col) / 2, x = (c: number) => c * col - left;
  const itemChars = maxOf(steps.map((s) => maxOf(s.items.map((it) => len(textOf(it))))), 1), ifs = fitText(itemChars, 0.86, 0.5);
  const top = n ? 2.05 : 0, y = (d: number) => top + d * LEVEL, end = y(depth) + 1;
  const deep = Math.max(depth + 1, maxOf(steps.map((s) => s.stack?.length ?? 0)));
  const frameChars = maxOf(steps.map((s) => maxOf((s.stack ?? []).map((e) => len(e.text)))), 1);
  const pw = Math.max(2.2, frameChars * 0.6 * 0.44 + 0.4), sx = left + col / 2 + 0.6 + pw / 2, foot = end - 0.55;
  const box: Box = [-left - Math.max(0.7, nodeW("0".repeat(chars)) / 2), sx + pw / 2 + 0.2, -0.6, end, -0.2, 0.6];
  const pose = (index: number): Pose => {
    const step = steps[index]!, pieces: Record<string, Piece> = {}, edges: Edge[] = [], tags: Tag[] = [], active: [number, number][] = [];
    let call: Callout | null = null;
    if (step.items.length) pieces["tray"] = tray(x(0) - 0.62, x(step.items.length - 1) + 0.62, 0, { d: 1.16, h: 0.2, z: -0.2, r: 0.26, fl: -0.2 });
    if (step.range && step.items.length) {
      const [a, b] = step.range;
      pieces["range"] = { x: (x(a) + x(b)) / 2, y: 0, z: 0, w: x(b) - x(a) + 1.08, d: 1.06, h: 0.07, r: 0.22, f: "yellow", flat: true, fl: 0, ns: true, in: 0 };
    }
    step.items.forEach((it, p) => {
      const inside = step.range && p >= step.range[0] && p <= step.range[1];
      pieces[`c${it.id}`] = { x: x(p), y: 0, z: inside ? 0.07 : 0, fl: inside ? 0.07 : 0, w: 0.92, d: 0.86, r: 0.16, h: 0.4, t: textOf(it), lt: "top", fs: ifs, ...paint(def, step.roles[p]) };
    });
    const live = new Set((step.stack ?? []).map((e) => e.id));
    for (const q of step.tree ?? []) {
      const qx = x(q.x ?? 0), qy = y(q.depth ?? 0), w = nodeW(q.text);
      pieces[`n${q.id}`] = { x: qx, y: qy, z: q.role === "key" ? 0.14 : 0, fl: 0, w, d: 1, r: 0.3, h: 0.5, t: q.text, lt: "top", fs, in: 1.2, ...paint(def, q.role) };
      if (q.parent !== null) edges.push({ id: `e${q.id}`, a: `n${q.parent}`, b: `n${q.id}`, f: live.has(q.id) ? "violet" : "slate", strong: live.has(q.id) });
      if (q.result !== undefined) tags.push({ id: `r${q.id}`, x: qx, y: qy + 0.5, z: 0, t: `= ${q.result}`, side: "below", gap: 3, loose: true, beside: w / 2, tone: "i", bold: true, size: 12 });
      if (q.role === "key") {
        call = roleCall(words, "key", `n${q.id}`);
        active.push([qx, qy]);
      }
    }
    pieces["well"] = { ...tray(sx - pw / 2 - 0.16, sx + pw / 2 + 0.16, foot - ((deep - 1) * FRAME) / 2, { h: 0.2, z: -0.2, r: 0.26, fl: -0.2 }), d: deep * FRAME + 0.24 };
    step.stack?.forEach((e, k) => {
      pieces[`s${e.id}`] = { x: sx, y: foot - k * FRAME, z: 0, w: pw, d: 0.92, h: 0.24, r: 0.18, t: e.text, lt: "top", fs: 0.44, in: 1, ...paint(def, e.role) };
    });
    tags.push({ id: "stack", x: sx, y: foot - (deep - 0.5) * FRAME - 0.12, z: 0, t: words.stage("call_stack"), side: "above", gap: 5, bold: true, size: 12 });
    return { pieces, edges, tags, call, focus: around(active, 2.2) };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, pitch: FRONT, room: [30, 10, 8, 2], text: { fs: Math.min(fs, 0.44, n ? ifs : 1), at: "top" }, floor: -0.2 } };
};
