// Database tables: the inputs and helper tables, and the result as it grows. Drawn in 2D
// only. Rows take the colour of what is happening to them.
import type { Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { Relation, RelationCell } from "../engine/types";
import { around, len, maxOf, rowName, type SceneBuilder } from "./common";
import { paint } from "./families";

const ROW = 0.84, FS = 0.46, GAP = 0.75;
/** Breaks a long table name near its middle, so it is no wider than it has to be. */
const inTwo = (t: string) => {
  const at = [...t.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - t.length / 2) - Math.abs(b - t.length / 2))[0];
  return at === undefined || t.length < 12 ? t : `${t.slice(0, at)}\n${t.slice(at + 1)}`;
};
const show = (v: RelationCell) => (v === null ? "NULL" : String(v));

export const relations: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx, all = steps.map((s) => s.relations!);
  const count = maxOf(all.map((r) => r.tables.length), 1);
  const tables = Array.from({ length: count + 1 }, (_, k) => {
    const seen = all.map((r) => (k === count ? r.result : r.tables[k])).filter((t): t is Relation => !!t);
    const cols = seen[0]!.columns.map((c, j) => Math.max(0.95, maxOf(seen.map((t) => maxOf([len(c), ...t.rows.map((r) => len(show(r.cells[j] ?? null)))]))) * 0.6 * FS + 0.3));
    return { cols, name: words.row(seen[0]!.label), rows: Math.max(1, maxOf(seen.map((t) => t.rows.length))) + 1 };
  });
  /** Column widths and the most rows of one table over the whole run; the result is last.
   * All in one line, or the result under the others; names on one line or two: whichever
   * comes out largest on a stage that is about half as wide again as high. */
  const width = (list: readonly { w: number }[]) => list.reduce((a, p) => a + p.w + GAP, -GAP);
  const layouts = [false, true].flatMap((broken) => {
    const HEAD = broken ? 1.35 : 0.8;
    const plans = tables.map((t) => ({ cols: t.cols, w: Math.max(maxOf((broken ? inTwo(t.name) : t.name).split("\n").map(len)) * 0.34, t.cols.reduce((a, b) => a + b, 0)), h: HEAD + t.rows * ROW }));
    const inputs = plans.slice(0, count), last = plans[count]!;
    return [false, true].map((under) => {
      const size = under ? { w: Math.max(width(inputs), last.w), h: maxOf(inputs.map((p) => p.h)) + last.h + 0.3 } : { w: width(plans), h: maxOf(plans.map((p) => p.h)) };
      return { broken, under, HEAD, plans, inputs, last, size, fit: Math.min(1.55 / size.w, 1 / size.h) * (broken ? 0.95 : 1) * (under ? 0.95 : 1) };
    });
  });
  const { broken, under, HEAD, plans, inputs, last, size } = layouts.reduce((a, b) => (b.fit > a.fit ? b : a));
  const spots = plans.map((_, k): [number, number] => (under && k === count ? [(size.w - last.w) / 2, maxOf(inputs.map((p) => p.h)) + 0.3] : [(k ? width(plans.slice(0, k)) + GAP : 0) + (under ? (size.w - width(inputs)) / 2 : 0), 0]));
  const box: Box = [0, size.w, 0, size.h, 0, 0.3];
  const pose = (index: number): Pose => {
    const pieces: Record<string, Piece> = {}, tags: Tag[] = [], active: [number, number][] = [];
    const draw = (t: Relation, k: number) => {
      const plan = plans[k]!, [x0, y0] = spots[k]!, xs = plan.cols.map((_, j) => x0 + plan.cols.slice(0, j).reduce((a, b) => a + b, 0));
      const cell = (id: string, j: number, row: number, text: string, extra: Partial<Piece>) => {
        pieces[id] = { x: xs[j]! + plan.cols[j]! / 2, y: y0 + HEAD + (row + 0.5) * ROW, z: 0, w: plan.cols[j]! - 0.04, d: ROW - 0.06, r: 0.09, h: 0.1, t: text, fs: FS, lt: "top", ns: true, in: 0, ...extra };
      };
      t.columns.forEach((c, j) => cell(`h${k}_${j}`, j, 0, c, { f: k === count ? "green" : "slate" }));
      t.rows.forEach((r, i) => {
        const role = r.role ?? "idle", busy = role === "key" || role === "compare" || role === "swap";
        r.cells.forEach((v, j) => cell(`t${k}_${r.id}_${j}`, j, i + 1, show(v), { ...paint(def, role), ...(role === "sorted" ? { dim: 0.45 } : {}), z: busy ? 0.1 : 0, quiet: !busy, ns: !busy }));
        if (busy) active.push([x0 + plan.w / 2, y0 + HEAD + (i + 1.5) * ROW]);
      });
      if (t.rows.length === 0) pieces[`none${k}`] = { x: x0 + plan.w / 2, y: y0 + HEAD + 1.5 * ROW, w: plan.w - 0.1, d: ROW - 0.14, h: 0.01, ghost: true, in: 0 };
      tags.push(rowName(`name${k}`, broken ? inTwo(words.row(t.label)) : words.row(t.label), x0 + 0.02, y0 + HEAD, { z: 0.1, loose: false, fixed: true }));
    };
    const r = all[index]!;
    r.tables.forEach(draw);
    draw(r.result, count);
    return { pieces, tags, focus: around(active, 2.4) };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, clear: [4, 0, true], only2d: true, room: [4, 6, 4, 6], text: { fs: FS, at: "top" } } };
};
