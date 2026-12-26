// Backtracking without a board: the outline of decisions, with the choices at hand and what
// has been found beside it. Drawn in 2D only.
import type { Box, Pose } from "@katabox/stage/canvas";
import { around, maxOf, rowName, type SceneBuilder } from "./common";
import { drawOutline, OUT_LINE, planOutline } from "./outline";
import { drawStrip, planStrip } from "./strip";

export const decision: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const plan = planOutline(steps.map((s) => s.decision), 9);
  const slots = planStrip(steps.map((s) => s.slots), 5.2, true), aux = planStrip(steps.map((s) => s.aux), 5.6, true);
  const sx = plan.width + 0.9, right = sx + maxOf([slots, aux].map((s) => (s ? s.per * s.cell + 0.2 : 0)));
  const auxY = (slots?.height ?? 0) - 0.55, tall = Math.max(plan.rows * OUT_LINE + 0.4, auxY + (aux?.height ?? 0));
  const box: Box = [0, Math.max(right, plan.width), -0.55, tall, 0, 0.5];
  const pose = (index: number): Pose => {
    const step = steps[index]!, o = drawOutline(ctx, step.decision, plan, 0, 0.4);
    if (!step.decision?.lines.length) o.pieces["none"] = { x: 0.65, y: 0.4 + OUT_LINE / 2, w: 1.3, d: 0.7, r: 0.18, h: 0.01, ghost: true, in: 0 };
    const s1 = drawStrip(ctx, step.slots, slots, "s", sx, -0.55), s2 = drawStrip(ctx, step.aux, aux, "x", sx, auxY);
    // A tree too wide for the stage follows the line being worked on.
    const now = o.current ? o.pieces[o.current] : undefined;
    return { focus: around(now ? [[now.x, now.y]] : [], 1), pieces: { ...o.pieces, ...s1.pieces, ...s2.pieces }, lines: o.lines, tags: [rowName("out", words.row("decisions").replace(/ \(.*/, ""), 0, 0.4, { z: 0 }), ...s1.tags, ...s2.tags], pins: [...s1.pins, ...s2.pins] };
  };
  return { pose, shot: { box, flat: "top", yaw: 0, only2d: true, room: [6, 6, 6, 6], text: { fs: Math.min(plan.fs, slots?.fs ?? 1, aux?.fs ?? 1), at: "top" } } };
};
