// A heap twice: as the array it really is, and as a tree of discs in front of it. A swap
// moves the same two values in both.
import type { Box, Edge, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { FRONT, around, fitText, len, maxOf, S, tray, type SceneBuilder } from "./common";
import { paint } from "./families";
import { pinsOf, rowCall, textOf } from "./row";

const LEVEL = 1.5;

/** Column of every place of a complete binary tree of `n` nodes, left to right. */
export function heapColumns(n: number): number[] {
  const col = new Array<number>(n).fill(0);
  let next = 0;
  const walk = (i: number) => {
    if (i >= n) return;
    walk(2 * i + 1);
    col[i] = next++;
    walk(2 * i + 2);
  };
  walk(0);
  return col;
}

export const heap: SceneBuilder = (ctx) => {
  const { steps, def } = ctx;
  const n = maxOf(steps.map((s) => s.items.length), 1);
  const cols = heapColumns(n);
  const chars = maxOf(steps.map((s) => maxOf(s.items.map((it) => len(textOf(it))))), 1);
  const fs = fitText(chars, 0.9, 0.52), half = ((n - 1) * S) / 2;
  const rowY = 0, top = steps.some((s) => s.pointers.length > 0) ? 2.45 : 2.15;
  const x = (p: number) => p * S - half, tx = (p: number) => cols[p]! * S - half, ty = (p: number) => top + Math.floor(Math.log2(p + 1)) * LEVEL;
  const wide = Math.max(half + 0.75, 2.6);
  const box: Box = [-wide, wide, -0.6, ty(n - 1) + 0.65, -0.2, 0.7];
  const pose = (index: number): Pose => {
    const step = steps[index]!, size = step.heap ?? step.items.length, pieces: Record<string, Piece> = {}, edges: Edge[] = [], tags: Tag[] = [], active: [number, number][] = [];
    if (step.items.length) pieces["tray"] = tray(x(0) - 0.66, x(step.items.length - 1) + 0.66, rowY, { d: 1.2, h: 0.2, z: -0.2, r: 0.26, fl: -0.2 });
    else pieces["empty"] = { x: 0, y: 0, w: 1, d: 1, r: 0.5, h: 0.01, ghost: true, in: 0 };
    step.items.forEach((it, p) => {
      const role = step.roles[p] ?? "idle", busy = role !== "idle" && role !== "out" && role !== "sorted", look = paint(def, role), t = textOf(it);
      if (p < size) {
        pieces[`n${it.id}`] = { x: tx(p), y: ty(p), z: busy ? 0.12 : 0, fl: 0, w: 1, d: 1, r: 0.5, h: 0.5, t, lt: "top", fs, in: 1.2, ...look };
        if (p > 0) {
          const up = step.items[(p - 1) >> 1]!, both = role !== "idle" && (step.roles[(p - 1) >> 1] ?? "idle") !== "idle" && busy;
          edges.push({ id: `e${p}`, a: `n${up.id}`, b: `n${it.id}`, f: both ? "orange" : "slate" });
        }
      }
      pieces[`c${it.id}`] = { x: x(p), y: rowY, z: 0, w: 0.92, d: 0.86, r: 0.16, h: 0.4, t, lt: "top", fs, in: 0.8, ...look };
      tags.push({ id: `i${p}`, x: x(p), y: rowY + 0.6, z: -0.1, t: String(p), side: "edge", weak: true, size: 11 });
      if (busy) active.push([p < size ? tx(p) : x(p), p < size ? ty(p) : rowY]);
    });
    const call = ctx.compare ? null : rowCall(ctx, step, index);
    if (call) {
      call.weak = true;
      const node = `n${call.at.slice(1)}`;
      if (pieces[node]) call.at = node;
    }
    const pins = pinsOf(step.pointers, (at) => ({ x: x(at), y: rowY + 0.6, z: -0.1 }));
    return { pieces, edges, tags, pins, call, focus: around(active, 2) };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, pitch: FRONT, room: [32, 2, 8, 2], text: { fs, at: "top" }, floor: -0.2 } };
};
