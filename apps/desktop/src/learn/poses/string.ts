// Texts and patterns: rows of letters that share their columns, so a shifted pattern slides
// under the text, with rows of numbers in line. Sorted suffixes stand beside them.
import type { Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { StringRow } from "../engine/types";
import { FRONT, around, fitText, len, maxOf, rowName, tray, type SceneBuilder } from "./common";
import { paint } from "./families";

const ITEM = 0.92;

export const string: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx;
  const rows = steps.map((s) => s.strings?.rows ?? []);
  const wide = maxOf(rows.map((l) => maxOf(l.map((r) => r.offset + r.cells.length))), 1), high = maxOf(rows.map((l) => l.length), 1);
  // Long texts are drawn small, but the rows' names are not: they need more of the floor.
  const ROW = wide > 14 ? 3.5 : 2.6;
  const show = (v: StringRow["cells"][number]) => (v === null ? "" : String(v));
  const chars = maxOf(rows.map((l) => maxOf(l.map((r) => maxOf(r.cells.map((v) => len(show(v))))))), 1), fs = fitText(chars, 0.92, 0.62);
  const lists = steps.map((s) => s.strings?.lines ?? []), items = maxOf(lists.map((l) => l.length));
  const lineChars = maxOf(lists.map((l) => maxOf(l.map((q) => len(q.text))))), lw = Math.max(1.4, lineChars * 0.6 * 0.46 + 0.45), lx = wide + 1.1;
  const end = (high - 1) * ROW + 0.6;
  const box: Box = [-0.6, items ? lx + lw + 0.1 : wide - 0.4, -0.6, Math.max(end, items ? items * ITEM - 0.4 : 0), -0.2, 0.6];
  const parts: Box[] = [[-0.6, wide - 0.4, -0.6, end, -0.2, 0.6], ...(items ? [[lx - 0.4, lx + lw + 0.1, -0.6, items * ITEM - 0.4, 0, 0.6] as Box] : [])];
  const pose = (index: number): Pose => {
    const s = steps[index]!.strings, pieces: Record<string, Piece> = {}, tags: Tag[] = [], active: [number, number][] = [];
    s?.rows.forEach((row, r) => {
      const y = r * ROW, letters = row.kind === "letters";
      if (row.cells.length) pieces[`tray${r}`] = tray(row.offset - 0.6, row.offset + row.cells.length - 0.4, y, { d: 1.12, h: 0.2, z: -0.2, r: 0.24, fl: -0.2 });
      row.cells.forEach((v, j) => {
        const x = row.offset + j, role = row.roles?.[j] ?? "idle", on = role !== "idle" && role !== "out";
        pieces[`r${r}_${j}`] = v === null
          ? { x, y, w: 0.9, d: 0.82, h: 0.01, ghost: true, in: 0 }
          : { x, y, z: role === "key" || role === "swap" ? 0.12 : 0, fl: 0, w: 0.92, d: 0.84, r: 0.14, h: on ? 0.42 : letters ? 0.3 : 0.12, t: show(v), fs, lt: "top", quiet: !letters && !on, in: 0.5, ...paint(def, role) };
        if (role === "key" || role === "swap") active.push([x, y]);
        else if (role === "compare" && !letters) active.push([x, y]);
      });
      tags.push(rowName(`row${r}`, words.row(row.label), Math.min(row.offset, wide - 1) - 0.5, y - (r ? 0.62 : 0.42), { z: r ? 0 : 0.3, gap: r ? 2 : 26 }));
    });
    const first = s?.rows[0];
    first?.cells.forEach((_, j) => tags.push({ id: `i${j}`, x: j + first.offset, y: -0.42, z: 0.54, t: String(j), side: "above", gap: 2, weak: true, size: 11 }));
    s?.lines?.forEach((l, k) => {
      const y = k * ITEM, role = l.role ?? "idle", id = `l${l.note ?? k}`;
      pieces[id] = { x: lx + lw / 2, y, z: 0, w: lw, d: 0.62, r: 0.16, h: 0.3, t: l.text, left: true, fs: 0.46, lt: "top", in: 0.5, ...paint(def, role) };
      if (l.note) tags.push({ id, x: lx - 0.05, y, z: 0.2, t: l.note, side: "left", gap: 4, bold: true, size: 12 });
      if (role === "key") active.push([lx + lw / 2, y]);
    });
    if (items && s?.lines?.length) tags.push(rowName("list", words.row(s.linesLabel ?? "list").replace(/ \(.*/, ""), lx, -0.42, { z: 0.3 }));
    return { pieces, tags, focus: around(active, 3) };
  };
  return { pose, shot: { box, parts, flat: "top", yaw: 0, pitch: FRONT, clear: [40, 0, true], room: [44, 4, 8, 4], text: { fs: Math.min(fs, items ? 0.46 : 1), at: "top" }, floor: -0.2 } };
};
