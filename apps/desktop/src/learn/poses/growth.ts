// Big-O as built things: one block is one step, the same size in every shape. One block for
// O(1), a line for O(n), a floor for O(n²); double n and see which shapes explode.
import type { Family, Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { GROWTH_CLASSES } from "../engine/growth";
import { maxOf, tray, type SceneBuilder } from "./common";

const FAMILIES: readonly Family[] = ["green", "violet", "blue", "yellow", "orange", "red"];
const GAP = 1.1;
/** 2ⁿ soon has more steps than blocks fit: it stands as a tower with its number. */
const TOWER = 7;
/** Times at a million items, one step per nanosecond (as KataBox shows them). */
const AT_SCALE = ["1 ns", "20 ns", "1 ms", "20 ms", "\u2248 17 min", null] as const;

export const growth: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const N = maxOf(steps.map((s) => s.chart?.n ?? 1), 1), log = (n: number) => Math.floor(Math.log2(n)) + 1, W = [1, 1, 1, log(N), N, 2.4];
  const xs = W.map((_, k) => W.slice(0, k).reduce((a, w) => a + w + GAP, 0));
  const right = xs[5]! + W[5]!;
  // The rows of the last picture need the same room on screen whatever n is, so their labels fit.
  const deep = Math.max(N - 1, 0.3 * (right + N)), reach = steps.some((s) => s.growth?.atScale) ? deep / 2 + 0.8 : 0;
  const box: Box = [-0.3, right + 0.3, Math.min(-N, -N / 2 - reach) - 0.3, Math.max(0, -N / 2 + reach) + 0.3, -0.24, 2.2];
  const named = (k: number, extra: Partial<Tag>): Tag => ({ id: `c${k}`, x: xs[k]! + (k === 5 ? 1.2 : W[k]! / 2), y: 0.16, z: -0.2, t: GROWTH_CLASSES[k]!.label, side: "below", gap: k % 2 ? 31 : 6, loose: true, bold: true, tone: "ink", size: 12.5, ...extra });
  const pose = (index: number): Pose => {
    const step = steps[index]!, n = step.chart?.n ?? 1, shown = step.chart?.shown ?? 0, pieces: Record<string, Piece> = {}, tags: Tag[] = [];
    if (step.growth?.atScale) {
      // Lengths only rank the classes; the times say how far apart they really are.
      GROWTH_CLASSES.forEach((g, k) => {
        const w = 1.4 + (k * Math.max(3, right * 0.62 - 1.4)) / 5, y = -N / 2 - deep / 2 + (k * deep) / 5;
        pieces[`slab${k}`] = { x: w / 2, y, z: 0, w, d: Math.min(1.5, deep / 6.5), h: 0.3 + k * 0.22, r: 0.2, f: FAMILIES[k]!, in: 0 };
        tags.push({ id: `c${k}`, x: w + 0.2, y, z: 0, t: `${g.label}: ${AT_SCALE[k] ?? words.stage("bigo.years")}`, side: "right", gap: 6, bold: true, tone: "ink", size: 13 });
      });
      return { pieces, tags };
    }
    // Every shape has its plot from the start, as large as it will get.
    GROWTH_CLASSES.forEach((_, k) => {
      if (k < shown) return;
      const d = k === 0 ? 1 : k === 1 ? log(N) : k === 5 ? 2.4 : N;
      pieces[`plot${k}`] = { x: xs[k]! + W[k]! / 2, y: -d / 2, z: 0, w: W[k]!, d, h: 0.01, ghost: true, in: 0 };
      tags.push(named(k, { tone: "muted", bold: false }));
    });
    const built = step.vars["steps"], inLog = shown === 1 && typeof step.vars["i"] === "number";
    GROWTH_CLASSES.slice(0, inLog ? 2 : shown).forEach((g, k) => {
      const live = inLog && k === 1 && typeof built === "number", count = live ? built : g.f(n), x0 = xs[k]!, f = FAMILIES[k]!;
      const cols = k === 3 ? log(n) : k === 4 ? n : 1, rows = k === 0 ? 1 : k === 1 ? count : n;
      let h = 0.8;
      if (k < 5) {
        pieces[`tray${k}`] = tray(x0 - 0.16, x0 + cols + 0.16, -rows / 2, { d: rows + 0.32, h: 0.2, z: -0.2, r: 0.2, fl: -0.2 });
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) pieces[`g${k}_${c}_${r}`] = { x: x0 + c + 0.5, y: -r - 0.5, z: 0, w: 0.88, d: 0.88, h: 0.66, r: 0.12, f, ns: true, in: 0.8 };
      } else {
        h = Math.min(TOWER, 0.7 * count / 9);
        pieces[`tray${k}`] = tray(x0 - 0.16, x0 + 2.56, -1.2, { d: 2.72, h: 0.2, z: -0.2, r: 0.3, fl: -0.2 });
        pieces["tower"] = { x: x0 + 1.2, y: -1.2, z: 0, w: 2.3, d: 2.3, h: Math.max(0.6, h), r: 0.2, f, in: 0 };
      }
      if (k < shown) tags.push(named(k, {}));
      tags.push({ id: `n${k}`, x: x0 + (k === 5 ? 1.2 : cols / 2), y: k === 5 ? -2.4 : -rows, z: h, t: String(count), side: "above", gap: 4, bold: true, tone: "ink", size: 12.5, chip: true, loose: true });
    });
    return { pieces, tags, mv: 420 };
  };
  return { pose, shot: { box, flat: "top", yaw: 45, room: [26, 6, 48, 20], text: null, floor: -0.2 } };
};
