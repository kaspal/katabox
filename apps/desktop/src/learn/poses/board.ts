// Boards: queens stand on their squares, digits and letters are printed on them. Squares
// that are ruled out sink and carry a cross. The search's decisions stand beside it.
import type { Box, Callout, Line, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { Role } from "../engine/types";
import { FRONT, around, fitText, len, maxOf, roleCall, rowName, type SceneBuilder } from "./common";
import { paint } from "./families";
import { drawOutline, OUT_LINE, planOutline } from "./outline";
import { drawStrip, planStrip, stripAt } from "./strip";

export const board: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx, first = steps[0]!.board!;
  const { rows, cols, boxes } = first;
  const gap = boxes ? 0.16 : 0, at = (k: number): [number, number] => {
    const r = Math.floor(k / cols), c = k % cols;
    return [c + (boxes ? Math.floor(c / boxes) * gap : 0), r + (boxes ? Math.floor(r / boxes) * gap : 0)];
  };
  const [ex, ey] = at(rows * cols - 1);
  const chars = maxOf(steps.map((s) => maxOf(s.board!.cells.map(len))), 1), fs = fitText(chars, 0.9, 0.54);
  const outline = steps.some((s) => s.decision) ? planOutline(steps.map((s) => s.decision), Math.max(6, rows)) : null;
  const ox = ex + 1.5, right = outline ? ox + outline.width : ex + 0.55;
  const slots = planStrip(steps.map((s) => s.slots), Math.max(6, ex + 1)), lie = stripAt(slots, -0.5, ex + 0.5, ey + 0.8);
  const low = Math.max(ey + 0.55, outline ? outline.rows * OUT_LINE - 0.5 : 0);
  const box: Box = [-0.55, Math.max(right, lie.box[0]?.[1] ?? 0), -0.55, slots ? ey + 0.8 + slots.height : low, 0, 0.7];
  const parts: Box[] = [[-0.55, ex + 0.55, -0.55, ey + 0.55, 0, 0.7], ...(outline ? [[ox, right, -0.55, low, 0, 0.5] as Box] : []), ...lie.box];
  const pose = (index: number): Pose => {
    const step = steps[index]!, b = step.board!, pieces: Record<string, Piece> = {}, tags: Tag[] = [], active: [number, number][] = [];
    const shade = new Set(b.shade ?? []), given = new Set(b.given ?? []), path = b.path ?? [];
    let call: Callout | null = null;
    b.cells.forEach((t, k) => {
      const [x, y] = at(k), role: Role = b.roles[k] ?? "idle", queen = t === "Q", dark = !!b.checker && (Math.floor(k / cols) + (k % cols)) % 2 === 1;
      const cell = { x, y, w: 0.95, d: 0.95, r: 0.1, ns: true, in: 0 } satisfies Piece;
      if (queen) {
        pieces[`k${k}`] = { ...cell, h: 0.16, f: dark ? "slate" : "sand" };
        pieces[`q${k}`] = { x, y, z: 0.16, fl: 0.16, w: 0.74, d: 0.74, r: 0.37, h: 0.18, t: "Q", fs: 0.5, lt: "top", in: 1.4, ...(role === "idle" ? { f: "violet" as const } : paint(def, role)) };
      } else if (role === "idle") {
        const no = shade.has(k);
        pieces[`k${k}`] = {
          ...cell, h: no ? 0.06 : given.has(k) ? 0.3 : 0.16, lt: "top", fs: no ? 0.46 : fs, quiet: no,
          t: t || (no ? "\u2715" : ""), f: given.has(k) ? "slate" : dark ? "slate" : t && b.given ? "blue" : "sand", dim: no ? 0.45 : 0,
        };
      } else pieces[`k${k}`] = { ...cell, h: role === "out" ? 0.06 : 0.22, t, fs, lt: "top", ...paint(def, role) };
      if (role === "key" || role === "compare") active.push([x, y]);
      if (role === "key" && !ctx.compare) call = roleCall(words, role, queen ? `q${k}` : `k${k}`);
    });
    const lines: Line[] = path.slice(1).map((k, j) => {
      const [ax, ay] = at(path[j]!), [bx, by] = at(k);
      return { id: `p${path[j]}-${k}`, pts: [[ax + (bx - ax) * 0.34, ay + (by - ay) * 0.34, 0.31], [ax + (bx - ax) * 0.66, ay + (by - ay) * 0.66, 0.31]], c: "j", w: 4 };
    });
    const o = outline ? drawOutline(ctx, step.decision, outline, ox, -0.5) : null;
    if (o && !step.decision?.lines.length) pieces["none"] = { x: ox + 0.6, y: OUT_LINE / 2 - 0.5, w: 1.1, d: 0.7, r: 0.18, h: 0.01, ghost: true, in: 0 };
    if (o) tags.push(rowName("out", words.row("decisions"), ox, -0.4, { z: 0.1 }));
    const s = drawStrip(ctx, step.slots, slots, "s", lie.x, ey + 0.8);
    return { pieces: { ...pieces, ...o?.pieces, ...s.pieces }, lines: [...lines, ...(o?.lines ?? [])], tags: [...tags, ...s.tags], pins: s.pins, call, focus: around(active, 2) };
  };
  const text = ctx.compare ? null : { fs: Math.min(fs, 0.46, outline?.fs ?? 1, slots?.fs ?? 1), at: "top" as const };
  return { pose, shot: { box, parts, flat: "top", yaw: outline ? 0 : 45, ...(outline ? { pitch: FRONT } : {}), room: [32, 4, 6, 4], text } };
};
