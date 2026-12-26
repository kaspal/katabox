// Intervals as long blocks on a time scale, one lane each, with the moment that matters as
// a line across them and the result on a lane of its own in front.
import type { Box, Callout, Line, Piece, Pose, Tag } from "@katabox/stage/canvas";
import { FRONT, len, maxOf, roleCall, rowName, tray, type SceneBuilder } from "./common";
import { paint } from "./families";

const LANE = 1.02, FS = 0.44;

export const timeline: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx, all = steps.map((s) => s.timeline!);
  const lo = Math.min(...all.map((t) => t.min)), hi = Math.max(lo + 1, maxOf(all.map((t) => t.max)));
  const u = Math.max(0.42, Math.min(1.1, 11 / (hi - lo))), x = (v: number) => (v - lo) * u;
  const lanes = maxOf(all.map((t) => t.bars.length), 1), floor = lanes * LANE - 0.4, axis = floor + 0.12;
  const out = all.some((t) => t.output), outY = axis + 3.2;
  const box: Box = [-0.95, x(hi) + 0.3, -0.6, out ? outY + 0.65 : axis + 0.5, -0.2, 0.7];
  const pose = (index: number): Pose => {
    const t = all[index]!, pieces: Record<string, Piece> = {}, tags: Tag[] = [], lines: Line[] = [];
    let call: Callout | null = null;
    pieces["tray"] = { ...tray(-0.3, x(hi) + 0.3, (floor - 0.6) / 2, { h: 0.2, z: -0.2, r: 0.3, fl: -0.2 }), d: floor + 0.72 };
    const block = (id: string, start: number, end: number, y: number, look: Partial<Piece>) => {
      const w = Math.max(0.24, x(end) - x(start) - 0.06), t0 = `${start}\u2013${end}`, fits = len(t0) * 0.6 * FS + 0.12 <= w;
      pieces[id] = { x: (x(start) + x(end)) / 2, y, z: 0, fl: 0, w, d: 0.68, r: 0.16, h: 0.4, fs: FS, lt: "top", in: 0.8, ...(fits ? { t: t0 } : {}), ...look };
      // A short block at the far end is named on its left: on its right there is no room.
      const late = x(end) + len(t0) * 0.3 > x(hi);
      if (!fits) tags.push({ id, x: late ? x(start) : x(end), y, z: 0.23, t: t0, side: late ? "left" : "right", gap: 5, loose: true, bold: true, tone: "ink", size: 12 });
    };
    t.bars.forEach((b, k) => {
      const y = k * LANE, role = b.role ?? "idle";
      block(`b${b.id}`, b.start, b.end, y, { ...paint(def, role), z: role === "key" ? 0.2 : 0 });
      tags.push({ id: `n${b.id}`, x: -0.34, y, z: 0, t: `#${b.id}`, side: "left", gap: 4, size: 11 });
      if (role === "key") call = roleCall(words, role, `b${b.id}`);
    });
    for (let v = lo; v <= hi; v++) {
      const main = v === t.mark;
      if (main || hi - lo <= 25 || (v - lo) % 2 === 0) tags.push({ id: `t${v}`, x: x(v), y: axis + 0.02, z: -0.2, t: String(v), side: "below", gap: 2, weak: !main, size: 11, ...(main ? { bold: true, tone: "ink" as const } : {}) });
    }
    if (t.mark !== null && t.mark !== undefined) lines.push({ id: "mark", pts: [[x(t.mark), -0.62, 0.02], [x(t.mark), axis, 0.02]], c: "n", w: 3, dash: true, under: true });
    if (t.output) {
      pieces["outTray"] = tray(-0.3, x(hi) + 0.3, outY, { d: 1.05, h: 0.2, z: -0.2, r: 0.26, fl: -0.2 });
      t.output.forEach((o, k) => block(`o${k}`, o.start, o.end, outY, paint(def, o.role ?? "sorted")));
      tags.push(rowName("out", words.row(t.outputLabel ?? "output"), -0.25, outY - 0.5, { z: 0.3, gap: 2 }));
    }
    return { pieces, tags, lines, call };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, pitch: FRONT, room: [34, 8, 8, 4], text: { fs: FS, at: "top" }, floor: -0.2 } };
};
