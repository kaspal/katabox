// The kinds that are a row of values: arrays, merges, the monotonic stack, and buckets,
// whose lanes lie in front of the row.
import type { Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { Item, Step } from "../engine/types";
import { around, fitTop, len, looks, maxOf, S, tray, type SceneBuilder } from "./common";
import { rowScene, textOf } from "./row";

export const array: SceneBuilder = (ctx) => rowScene(ctx, { bars: !!ctx.compare && ctx.def.compareGroup === "sort" });
export const merge: SceneBuilder = (ctx) => rowScene(ctx, { bars: !!ctx.compare });
export const monostack: SceneBuilder = (ctx) =>
  rowScene(ctx, {
    strip: (step: Step) => ({
      label: "stack",
      cells: (step.stack ?? []).map((e): Item => ({ id: e.id, value: 0, text: e.text })),
      roles: Object.fromEntries((step.stack ?? []).map((e, k) => [k, e.role ?? "idle"])),
    }),
  });

/** Lanes that fill towards the reader, one per bucket, under the row they come from. */
export const buckets: SceneBuilder = (ctx) => {
  const { steps } = ctx;
  const row = rowScene(ctx, { bars: false });
  const n = maxOf(steps.map((s) => s.items.length), 1), m = maxOf(steps.map((s) => s.buckets?.length ?? 0), 1);
  const depth = Math.max(2, maxOf(steps.map((s) => s.bucketDepth ?? maxOf((s.buckets ?? []).map((b) => b.items.length)))));
  const labels = maxOf(steps.map((s) => maxOf((s.buckets ?? []).map((b) => len(b.label)))), 1);
  // Deep buckets make the picture small: the ranges then take turns on two lines.
  const narrow = labels > 3 && depth > 4;
  const wide = Math.max(n - 1, m - 1) * S;
  const pitch = Math.max(S, Math.min(2.2, wide / Math.max(1, m - 1)), labels * 0.36);
  const x0 = Math.max(0, ((n - 1) * S - (m - 1) * pitch) / 2), y0 = 2.9, step1 = 1.02;
  const end = y0 + (depth - 1) * step1 + 0.62;
  const [bx0, bx1, by0, , bz0, bz1] = row.shot.box;
  // The lanes' labels count as part of the scene, so no button lies over them.
  const low = end + 0.85 + (narrow ? 1 : 0);
  const box: Box = [Math.min(bx0, x0 - 0.7), Math.max(bx1, x0 + (m - 1) * pitch + 0.7), by0, low, bz0, bz1];
  const fs = fitTop(maxOf(steps.map((s) => maxOf(s.items.map((it) => len(textOf(it))))), 1), 0.88, 0.56);
  const parts: Box[] = [[bx0, (n - 1) * S + 0.75, by0, 0.7, bz0, 1], [x0 - 0.7, x0 + (m - 1) * pitch + 0.7, y0 - 0.7, low, bz0, 0.7]];
  const pose = (index: number): Pose => {
    const step = steps[index]!, base = row.pose(index);
    const pieces: Record<string, Piece> = { ...base.pieces }, tags: Tag[] = [];
    // Numbers lie on top of the blocks: in a lane one block stands in front of the next.
    for (const [id, p] of Object.entries(pieces)) if (id[0] === "c") pieces[id] = { ...p, h: 0.5, lt: "top", fs };
    const active: [number, number][] = [];
    step.buckets?.forEach((b, k) => {
      const x = x0 + k * pitch, on = step.bucket === k;
      pieces[`lane${k}`] = { ...tray(x - 0.55, x + 0.55, (y0 + end) / 2 - 0.05, { d: end - y0 + 0.62, h: 0.2, z: -0.2, r: 0.22, fl: -0.2 }), ...(on ? { f: "yellow" as const } : {}) };
      tags.push({ id: `lane${k}`, x, y: end + 0.28 + (narrow && k % 2 ? 1 : 0), z: -0.2, t: b.label, side: "below", gap: 5, bold: true, tone: on ? "ink" : "muted", size: 12 });
      if (on) active.push([x, y0]);
      b.items.forEach((it, j) => {
        pieces[`c${it.id}`] = { x, y: y0 + j * step1, z: 0, fl: 0, h: 0.5, t: textOf(it), fs, lt: "top" as const, ...looks("idle"), ...(on && j === b.items.length - 1 ? { f: "yellow" as const } : { f: "blue" as const }) };
        if (on && j === b.items.length - 1) active.push([x, y0 + j * step1]);
      });
    });
    for (const p of step.pointers) active.push([p.at * S, 0]);
    return { ...base, pieces, tags, focus: around(active, 1.2) };
  };
  return { pose, shot: { ...row.shot, box, parts, room: [30, 0, 4, 0], text: ctx.compare ? null : { fs, at: "top" } } };
};
