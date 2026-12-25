// Maps: walls stand up, explored cells rise a little, the path lifts out at the end.
import type { Role } from "../engine/types";
import type { Box, Callout, Piece, Pose, Shot } from "@katabox/stage/canvas";
import { KMAX, around, maxOf, roleCall, type SceneBuilder } from "./common";
import { paint } from "./families";

const HEIGHT: Record<Role, number> = { idle: 0.1, out: 0.1, sorted: 0.2, pivot: 0.16, compare: 0.24, key: 0.28, swap: 0.26 };

export const grid: SceneBuilder = (ctx) => {
  const { steps, def } = ctx;
  const rows = maxOf(steps.map((s) => s.grid?.rows ?? 0), 1), cols = maxOf(steps.map((s) => s.grid?.cols ?? 0), 1);
  const texts = steps.some((s) => s.grid && (s.grid.start || s.grid.goal || s.grid.cells.some((v) => v > 1) || Object.keys(s.grid.text).length > 0));
  const chars = maxOf(steps.map((s) => maxOf(Object.values(s.grid?.text ?? {}).map((t) => t.length))), 1);
  const fs = chars > 2 ? 0.4 : 0.44;
  // Low walls while cells carry numbers: a tall one would hide the cell behind it.
  const wall = texts ? 0.36 : 0.62;
  const box: Box = [-0.6, cols - 0.4, -0.6, rows - 0.4, 0, 0.8];
  const shot: Shot = { box, flat: "top", yaw: 45, room: [30, 2, 6, 2], text: texts && !ctx.compare ? { fs, at: "top" } : null, kmax: KMAX };

  const pose = (index: number): Pose => {
    const g = steps[index]!.grid!, step = steps[index]!;
    const pieces: Record<string, Piece> = {};
    const active: [number, number][] = [];
    const onPath = new Set(g.path);
    let call: Callout | null = null;
    g.cells.forEach((v, k) => {
      const r = Math.floor(k / g.cols), c = k % g.cols, role: Role = g.roles[k] ?? "idle";
      const start = g.start?.[0] === r && g.start[1] === c, goal = g.goal?.[0] === r && g.goal[1] === c;
      if (v === 1) {
        pieces[`t${k}`] = { x: c, y: r, w: 0.93, d: 0.93, r: 0.14, h: wall, f: "slate", in: 0.7 };
        return;
      }
      const label = start ? "S" : goal ? "G" : (g.text[k] ?? (v >= 2 ? String(v) : ""));
      const path = onPath.has(k);
      pieces[`t${k}`] = {
        x: c, y: r, w: 0.93, d: 0.93, r: 0.14, h: path ? 0.26 : start || goal ? 0.24 : HEIGHT[role], ns: !path && role !== "key" && role !== "compare", in: 0.7,
        t: label, fs, lt: "top", quiet: g.text[k] === undefined && !start && !goal,
        ...(path ? { f: "green" } : (start || goal) && (role === "idle" || role === "pivot") ? { f: "yellow" } : paint(def, role)),
      };
      if (role === "key" || role === "compare" || (role === "swap" && !path)) active.push([c, r]);
      if (role === "key" && !ctx.compare) call = roleCall(ctx.words, "key", `t${k}`);
    });
    const p = step.narration.params ?? {}, last = g.path[g.path.length - 1];
    if (g.path.length > 1 && last !== undefined && !ctx.compare) {
      const cost = p["cost"] ?? p["length"] ?? p["dist"] ?? step.vars["cost"];
      if (cost !== undefined && cost !== null) call = { at: `t${last}`, t: `= ${cost}`, c: "i" };
      active.length = 0;
    }
    return {
      pieces, call, focus: around(active, 1.6), mv: 320,
      // Short links across the borders: they join the cells and leave the numbers free.
      lines: g.path.slice(1).map((k, j) => {
        const a = g.path[j]!, ax = a % g.cols, ay = Math.floor(a / g.cols), dx = (k % g.cols) - ax, dy = Math.floor(k / g.cols) - ay;
        return { id: `p${a}-${k}`, pts: [[ax + dx * 0.36, ay + dy * 0.36, 0.27], [ax + dx * 0.64, ay + dy * 0.64, 0.27]], c: "i", w: 3.5 };
      }),
    };
  };
  return { pose, shot };
};
