// Tables being filled: the cell worked on is lifted, arrows come from the cells it reads,
// and the way back through the full table turns green. Long one-line tables wrap, so the
// numbers stay readable. Input values and results lie in front.
import type { Box, Line, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { DPData, Role } from "../engine/types";
import { FRONT, around, fitText, len, maxOf, rowName, type SceneBuilder } from "./common";
import { familyOf } from "./families";
import { drawStrip, planStrip } from "./strip";

const show = (v: number | null) => (v === null ? "" : v >= 1e6 ? "\u221e" : String(v));

export const dp: SceneBuilder = (ctx) => {
  const scene = drawTable(ctx);
  // Rows below a table leave the sides of a wide pane empty.
  return ctx.steps.some((s) => s.slots || s.aux) ? { ...scene, wide: () => drawTable({ ...ctx, beside: true }) } : scene;
};

const drawTable: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx;
  const all = steps.map((s) => s.dp).filter((d): d is DPData => !!d);
  const rows = maxOf(all.map((d) => d.cells.length), 1), cols = maxOf(all.map((d) => d.cells[0]?.length ?? 0), 1);
  // Rows are a little further apart than columns: seen at an angle they draw together.
  const ROW = 1.1;
  const chars = maxOf(all.map((d) => maxOf(d.cells.flat().map((v) => len(show(v))))), 1);
  const heads = maxOf(all.map((d) => maxOf(d.colLabels.map(len))), 1);
  const want = 0.54, cw = Math.max(1, Math.min(1.7, chars * 0.6 * 0.46 + 0.24), heads > 3 ? heads * 0.3 : 0), fs = fitText(chars, cw - 0.12, want);
  const names = maxOf(all.map((d) => maxOf((d.rowLabels ?? []).map(len))));
  // A long table goes on in a second part beside the first.
  const down = rows > 10 ? Math.ceil(rows / 2) : rows, parts = Math.ceil(rows / down), partW = cols * cw + 0.7 + names * 0.3;
  const per = rows <= 2 && cols > 10 ? Math.ceil(cols / 2) : cols, blocks = Math.ceil(cols / per), blockH = down * ROW + 1.7;
  const at = (r: number, c: number): [number, number] => [(c % per) * cw + Math.floor(r / down) * partW, (r % down) * ROW + Math.floor(c / per) * blockH];
  const end = (blocks - 1) * blockH + (down - 1) * ROW + 0.5;
  const title = maxOf(all.map((d) => len(words.row(d.label))));
  const x0 = -cw / 2 - 0.1, x1 = (parts - 1) * partW + (per - 1) * cw + cw / 2 + 0.1;
  const beside = !!ctx.beside, room = beside ? 6.2 : Math.max(6, x1 - x0), rowX = beside ? x1 + 0.8 : x0;
  const slots = planStrip(steps.map((s) => s.slots), room), aux = planStrip(steps.map((s) => s.aux), room);
  const rowsH = (slots?.height ?? 0) + (aux?.height ?? 0), y1 = beside ? Math.max(-0.9, (end - 0.6 - rowsH) / 2) : end + 0.7, y2 = y1 + (slots?.height ?? 0);
  const box: Box = [x0, Math.max(x1, ...[slots, aux].map((q) => (q ? rowX + q.per * q.cell + 0.2 : x1))), -0.6, beside ? Math.max(end, y1 + rowsH) : y2 + (aux?.height ?? 0), 0, 0.6];

  const pose = (index: number): Pose => {
    const step = steps[index]!, d = step.dp, pieces: Record<string, Piece> = {}, tags: Tag[] = [], lines: Line[] = [], active: [number, number][] = [];
    const has = (list: readonly [number, number][] | undefined, r: number, c: number) => !!list?.some(([a, b]) => a === r && b === c);
    const hot = d?.hot ?? null;
    // A table that grows row by row starts with the place of its first row.
    if (!d?.cells.length) for (let c = 0; c < cols; c++) pieces[`g${c}`] = { x: at(0, c)[0], y: at(0, c)[1], w: cw - 0.08, d: 0.92, r: 0.14, h: 0.01, ghost: true, in: 0 };
    if (d) {
      d.cells.forEach((row, r) => row.forEach((v, c) => {
        const [x, y] = at(r, c), id = `k${r}_${c}`, base = { x, y, w: cw - 0.08, d: 0.92, r: 0.14, ns: true, in: 0 };
        if (has(d.blocked, r, c)) {
          pieces[id] = { ...base, h: 0.26, f: "slate" };
          return;
        }
        const role: Role = hot && hot[0] === r && hot[1] === c ? "key" : has(d.deps, r, c) ? "compare" : has(d.path, r, c) ? "swap" : v === null ? "idle" : "sorted";
        const up = role === "key" ? 0.06 : role === "swap" ? 0.05 : 0;
        pieces[id] = { ...base, z: up, fl: 0, h: role === "idle" ? 0.06 : role === "sorted" ? 0.16 : 0.24, t: show(v), fs, lt: "top", f: role === "idle" ? "sand" : familyOf(def, role), quiet: role === "sorted", ...(up ? { ns: false } : {}) };
        if (role === "key" || role === "compare") active.push([x, y]);
      }));
      for (let q = 0; q < parts; q++) for (let c = 0; c < d.colLabels.length; c++) {
        const [x, y] = at(q * down, c), on = hot?.[1] === c && Math.floor(hot[0] / down) === q;
        tags.push({ id: `c${c}${q ? `_${q}` : ""}`, x, y: y - 0.5, z: 0.4, t: d.colLabels[c]!, side: "above", gap: 2, size: 11, bold: on, tone: on ? "ink" : "muted" });
      }
      d.rowLabels?.forEach((l, r) => {
        const on = hot?.[0] === r;
        for (let b = 0; b < blocks; b++) tags.push({ id: `r${r}_${b}`, x: x0 + Math.floor(r / down) * partW, y: (r % down) * ROW + b * blockH, z: 0.1, t: l, side: "left", gap: 4, size: 11, bold: on, tone: on ? "ink" : "muted" });
      });
      tags.push(rowName("table", words.row(d.label), x0, -0.5, { z: 0.4, gap: 18, loose: false }));
      if (hot && !ctx.compare)
        for (const [r, c] of d.deps ?? []) {
          if (r === hot[0] && c === hot[1]) continue;
          const [ax, ay] = at(r, c), [bx, by] = at(hot[0], hot[1]), dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy);
          // Far apart, the arrow bows to the side with the fewest numbers in its way.
          const far = l > 1.6 * cw, s = (far ? 0.42 : 0.38) / l, size = Math.min(0.75, l * 0.18);
          const draw = (bow: number): Line["pts"] =>
            Array.from({ length: 9 }, (_, k) => {
              const q = s + ((1 - 2 * s) * k) / 8, arc = 4 * q * (1 - q);
              return [ax + dx * q + (dy / l) * bow * arc, ay + dy * q - (dx / l) * bow * arc, 0.32];
            });
          const crossed = (pts: Line["pts"]) => {
            let n = 0;
            d.cells.forEach((row, i) => row.forEach((v, j) => {
              const [x, y] = at(i, j);
              if (v !== null && !(i === r && j === c) && !(i === hot[0] && j === hot[1]) && pts.some((p) => Math.abs(p[0] - x) < len(show(v)) * 0.3 * fs + 0.1 && Math.abs(p[1] - y) < 0.44)) n++;
            }));
            return n;
          };
          const up = dx > 0 ? 1 : -1, pts = far ? [up, -up, up * 1.5, -up * 1.5, up * 0.5, -up * 0.5, 0].map((q) => draw(q * size)).reduce((best, p) => (crossed(p) < crossed(best) ? p : best)) : draw(0);
          lines.push({ id: `d${r}_${c}`, pts, c: "j", w: 2.4, arrow: true });
        }
    }
    const s1 = drawStrip(ctx, step.slots, slots, "s", rowX + 0.1, y1), s2 = drawStrip(ctx, step.aux, aux, "x", rowX + 0.1, y2);
    return { pieces: { ...pieces, ...s1.pieces, ...s2.pieces }, tags: [...tags, ...s1.tags, ...s2.tags], pins: [...s1.pins, ...s2.pins], lines, focus: around(active, 1.4) };
  };
  const text = ctx.compare ? null : { fs: Math.min(fs, slots?.fs ?? 1, aux?.fs ?? 1), at: "top" as const };
  return { pose, shot: { box, flat: "top", yaw: 0, pitch: FRONT, clear: [title > 38 ? 46 : 32, 0, title * 7 > per * parts * cw * 24], room: [title > 38 ? 58 : 44, 4, 8, 8 + names * 7], text } };
};
