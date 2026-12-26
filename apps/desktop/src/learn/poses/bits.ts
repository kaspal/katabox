// Numbers as rows of switches, one per place value, with a tower behind each place: every
// tower is twice the one to its right, so what a bit is worth can be seen.
import type { Box, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { BitRow } from "../engine/types";
import { len, maxOf, S, tray, type SceneBuilder } from "./common";

const ROW = 1.32, TALL = 2;

export const bits: SceneBuilder = (ctx) => {
  const { steps } = ctx;
  const places = Math.max(4, maxOf(steps.map((s) => maxOf((s.bits ?? []).map((r) => (r.value > 0 ? Math.floor(Math.log2(r.value)) + 1 : 1))))));
  const rows = maxOf(steps.map((s) => s.bits?.length ?? 0), 2);
  const x = (k: number) => (places - 1 - k) * S;
  const y0 = 2.35;
  const names = maxOf(steps.map((s) => maxOf((s.bits ?? []).map((r) => len(r.label)))), 1);
  // The names on the left count as part of the scene, so no button lies over them.
  const box: Box = [-0.9 - names * 0.2, (places - 1) * S + 0.7, -0.6, y0 + (rows - 1) * ROW + 0.6, -0.2, Math.max(0.8, TALL)];
  /** The number being worked out: the result row, else the first. */
  const focusRow = (list: readonly BitRow[]) => [...list].reverse().find((r) => r.role && r.role !== "idle") ?? list[0];
  const pose = (index: number): Pose => {
    const list = steps[index]!.bits ?? [], main = focusRow(list), pieces: Record<string, Piece> = {}, tags: Tag[] = [];
    for (let k = 0; k < places; k++) {
      const on = main ? (main.value >> k) & 1 : 0;
      // A tower standing means the place counts; knocked down, only its outline stays.
      pieces[`p${k}`] = on
        ? { x: x(k), y: 0, z: 0, h: Math.max(0.14, (TALL * 2 ** k) / 2 ** (places - 1)), f: "green", in: 0 }
        : { x: x(k), y: 0, z: 0, h: 0.01, ghost: true, in: 0 };
      // In front of the towers: on top, a tall one would hide what its neighbour is worth.
      tags.push({ id: `p${k}`, x: x(k), y: 0.62, z: 0, t: String(2 ** k), side: "below", gap: 2, bold: !!on, tone: on ? "ink" : "muted", size: 12.5 });
    }
    list.forEach((row, r) => {
      const y = y0 + r * ROW, result = row.role && row.role !== "idle";
      pieces[`tray${r}`] = tray(-0.66, (places - 1) * S + 0.66, y, { d: 1.18, h: 0.2, z: -0.2, r: 0.26, fl: -0.2 });
      for (let k = 0; k < places; k++) {
        const bit = (row.value >> k) & 1;
        pieces[`b${r}_${k}`] = { x: x(k), y, z: 0, h: bit ? 0.5 : 0.1, t: String(bit), fs: 0.46, lt: "top", quiet: !bit, f: bit ? (result ? "green" : r === 0 ? "yellow" : "blue") : "sand", in: 0.6 };
      }
      tags.push({ id: `l${r}`, x: -0.75, y, z: 0, t: row.label, side: "left", gap: 6, bold: true, tone: "ink", size: 13 });
      tags.push({ id: `v${r}`, x: (places - 1) * S + 0.75, y, z: 0, t: `= ${row.value}`, side: "right", gap: 6, bold: true, tone: result ? "i" : "ink", size: 13 });
    });
    return { pieces, tags };
  };
  return { pose, shot: { box, flat: "top", yaw: 45, room: [8, 40, 8, 4], text: { fs: 0.46, at: "top" }, floor: -0.2 } };
};
