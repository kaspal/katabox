// The plane: points on squared paper, segments and the hull as lines, the turn being tested
// as a shaded triangle. Drawn in 2D only: angles have to be true.
import type { Box, Callout, Line, Piece, Pose, Tag } from "@katabox/stage/canvas";
import type { Role } from "../engine/types";
import { maxOf, roleCall, tray, type SceneBuilder } from "./common";
import { paint } from "./families";

const SIDE = 9;
const TONE: Record<Role, Line["c"]> = { idle: "ink", out: "muted", pivot: "p", compare: "j", swap: "j", sorted: "i", key: "n" };

export const plane: SceneBuilder = (ctx) => {
  const { steps, def, words } = ctx, all = steps.map((s) => s.plane!);
  const max = maxOf(all.map((p) => p.max), 1), u = SIDE / max;
  const X = (x: number) => x * u, Y = (y: number) => (max - y) * u, gap = max <= 12 ? 1 : max <= 30 ? 5 : 10;
  const at = ([x, y]: readonly [number, number], z = 0.05): [number, number, number] => [X(x), Y(y), z];
  const box: Box = [-0.35, SIDE + 0.35, -0.35, SIDE + 0.35, -0.1, 0.2];
  const pose = (index: number): Pose => {
    const p = all[index]!, pieces: Record<string, Piece> = {}, lines: Line[] = [], tags: Tag[] = [];
    let call: Callout | null = null;
    pieces["paper"] = { ...tray(-0.35, SIDE + 0.35, SIDE / 2, { h: 0.1, z: -0.1, r: 0.3, fl: -0.1 }), d: SIDE + 0.7 };
    for (let k = 0; k <= max; k += gap) {
      lines.push({ id: `v${k}`, pts: [at([k, 0], 0), at([k, max], 0)], c: "muted", w: 0.5, under: true }, { id: `h${k}`, pts: [at([0, k], 0), at([max, k], 0)], c: "muted", w: 0.5, under: true });
      tags.push({ id: `x${k}`, x: X(k), y: SIDE + 0.36, z: 0, t: String(k), side: "below", gap: 2, size: 11 }, { id: `y${k}`, x: -0.36, y: Y(k), z: 0, t: String(k), side: "left", gap: 3, size: 11 });
    }
    if (p.polygon && p.polygon.length > 1) lines.push({ id: "hull", pts: p.polygon.map((q) => at(q)), c: "i", w: 3, under: true, ...(p.closed ? { closed: true, fill: true } : {}) });
    p.segments.forEach((s, k) => lines.push({ id: `s${k}`, pts: [at(s.a), at(s.b)], c: TONE[s.role ?? "idle"], w: s.role && s.role !== "idle" ? 3.5 : 2.5, under: true, ...(s.role === "compare" ? { dash: true } : {}) }));
    if (p.turn) lines.push({ id: "turn", pts: p.turn.map((q) => at(q, 0.06)), c: TONE[p.turnRole ?? "compare"], w: 2, dash: true, under: true, ...(p.turn.length > 2 ? { closed: true, fill: true } : {}) });
    for (const q of p.points) {
      const role = q.role ?? "idle", on = role !== "idle" && role !== "out", size = on ? 0.5 : 0.36;
      pieces[`p${q.id}`] = { x: X(q.x), y: Y(q.y), z: 0, w: size, d: size, r: size / 2, h: 0.14, in: 0.6, ...(role === "idle" ? { f: "slate" as const } : paint(def, role)) };
      tags.push({ id: `p${q.id}`, x: X(q.x), y: Y(q.y) - size / 2, z: 0.1, t: q.label ?? String(q.id), side: "above", gap: 2, loose: true, bold: true, tone: "ink", size: 12 });
      if (role === "key") call = roleCall(words, role, `p${q.id}`);
    }
    return { pieces, lines, tags, call };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, only2d: true, clear: [4, 24], room: [10, 10, 20, 22], text: null, floor: -0.1 } };
};
