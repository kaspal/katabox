// A stack stands as a tower: only its top can be reached. A queue is a ring of slots that
// head and tail walk around. What comes out lines up beside them.
import type { Box, Piece, Pin, Pose, Tag } from "@katabox/stage/canvas";
import type { Item, Step } from "../engine/types";
import { KMAX, around, fitText, len, looks, maxOf, roleCall, S, tray, type SceneBuilder } from "./common";
import { textOf } from "./row";
import { drawStrip, planStrip } from "./strip";

const chars = (steps: readonly Step[]) => maxOf(steps.map((s) => maxOf([...s.slots!.cells, ...(s.aux?.cells ?? [])].map((c) => (c ? len(textOf(c)) : 0)))), 1);
const tone = (t: string) => (t === "pivot" ? "p" : t === "key" ? "n" : t) as Pin["c"];

const tower: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const deep = Math.max(3, maxOf(steps.map((s) => s.slots!.cells.length))), out = maxOf(steps.map((s) => s.aux?.cells.length ?? 0));
  const H = 0.74, fs = fitText(chars(steps), 0.86, 0.46);
  const per = Math.min(6, Math.max(3, out)), lines = Math.ceil(out / per), ox = 3.1;
  const box: Box = [-1.1, out ? ox + (per - 1) * S + 0.6 : 1.1, -0.9, 0.9, -0.24, Math.max(deep * H + 0.5, lines * 1.5 + 0.4)];
  const pose = (index: number): Pose => {
    const step = steps[index]!, s = step.slots!, pieces: Record<string, Piece> = {}, tags: Tag[] = [], pins: Pin[] = [];
    pieces["tray"] = tray(-1, 1, 0, { d: 1.6, h: 0.24, z: -0.24, fl: -0.24 });
    if (s.cells.length === 0) pieces["gap"] = { x: 0, y: 0, w: 1.4, d: 1.1, h: 0.01, ghost: true, in: 0 };
    let call: Pose["call"] = null;
    s.cells.forEach((c, k) => {
      if (!c) return;
      const role = s.roles?.[k];
      pieces[`c${c.id}`] = { x: 0, y: 0, z: k * H, fl: k * H, w: 1.4, d: 1.1, h: H - 0.06, r: 0.18, t: textOf(c), fs, in: 1.6, ns: k > 0, ...looks(role) };
      if (role && role !== "idle") call = roleCall(words, role, `c${c.id}`);
    });
    for (const p of s.pointers ?? []) tags.push({ id: p.label, x: -0.75, y: 0, z: (p.at + 0.5) * H, t: `${p.label} \u2192`, side: "left", gap: 6, bold: true, tone: "j", size: 13 });
    tags.push({ id: "name", x: 0, y: 0.8, z: -0.12, t: words.row(s.label), side: "below", gap: 8, bold: true });
    step.aux?.cells.forEach((c, k) => {
      const x = ox + (k % per) * S, z = (lines - 1 - Math.floor(k / per)) * 1.5;
      if (c) pieces[`o${c.id}_${k}`] = { x, y: 0, z, fl: z, w: 0.92, d: 0.92, h: 0.66, t: textOf(c), fs, in: 0.8, ...(step.aux!.roles?.[k] ? { f: "green" as const } : looks("idle")) };
    });
    if (out) {
      for (let l = 0; l < lines; l++) pieces[`shelf${l}`] = tray(ox - 0.6, ox + (per - 1) * S + 0.6, 0, { d: 1.2, h: 0.14, z: l * 1.5 - 0.14, fl: -0.24, r: 0.2 });
      tags.push({ id: "out", x: ox + ((per - 1) * S) / 2, y: 0.6, z: -0.12, t: words.row(step.aux?.label ?? "output"), side: "below", gap: 8, bold: true });
    }
    return { pieces, tags, pins, call };
  };
  return { pose, shot: { box, flat: "front", yaw: 45, room: [36, 0, 26, 44], text: { fs, at: "front" }, floor: -0.24 } };
};

const ring: SceneBuilder = (ctx) => {
  const { steps, words } = ctx;
  const m = maxOf(steps.map((s) => s.slots!.cells.length), 1), fs = fitText(chars(steps), 0.86, 0.46);
  const R = Math.max(1.5, (m * 1.32) / (2 * Math.PI) + 0.1);
  const strip = planStrip(steps.map((s) => s.aux), Math.max(5, R * 2 + 1.6), false, true);
  const place = (k: number, r = R): [number, number] => [Math.sin((k / m) * 2 * Math.PI) * r, -Math.cos((k / m) * 2 * Math.PI) * r];
  const e = R + 1.1, sx = -Math.max(5, R * 2 + 1.6) / 2;
  const box: Box = [Math.min(-e, strip ? sx : 0), Math.max(e, strip ? sx + strip.per * strip.cell : 0), -e, e + (strip ? strip.height + 0.2 : 0), -0.2, 0.9];
  const pose = (index: number): Pose => {
    const step = steps[index]!, s = step.slots!, pieces: Record<string, Piece> = {}, tags: Tag[] = [];
    let call: Pose["call"] = null;
    pieces["ring"] = { x: 0, y: 0, z: -0.2, w: (R + 0.78) * 2, d: (R + 0.78) * 2, r: R + 0.78, h: 0.2, f: "slab", flat: true, fl: -0.2, in: 0 };
    const active: [number, number][] = [];
    s.cells.forEach((c: Item | null, k) => {
      const [x, y] = place(k), role = s.roles?.[k];
      if (c) pieces[`c${c.id}`] = { x, y, z: 0, w: 0.92, d: 0.92, h: 0.6, t: textOf(c), fs, in: 1, ...looks(role) };
      else pieces[`gap${k}`] = { x, y, w: 0.92, d: 0.92, h: 0.01, ghost: true, in: 0 };
      if (c && role && role !== "idle") {
        call = roleCall(words, role, `c${c.id}`);
        active.push([x, y]);
      }
      const [ix, iy] = place(k, R - 0.78);
      if (m > 3) tags.push({ id: `i${k}`, x: ix, y: iy, z: 0, t: String(k), side: "center", weak: true, size: 11 });
    });
    const pins: Pin[] = (s.pointers ?? []).map((p) => { const [x, y] = place(p.at, R + 0.5); active.push([x, y]); return { id: p.label, x, y, z: 0, t: p.label, c: tone(p.tone), ...(y < -R / 2 ? { above: true } : {}) }; });
    const o = drawStrip(ctx, step.aux, strip, "x", sx, e + 0.3);
    return { pieces: { ...pieces, ...o.pieces }, tags: [...tags, ...o.tags], pins, call, focus: around(active, 1.4) };
  };
  return { pose, shot: { box, flat: "top", yaw: 45, room: [30, 6, 14, 6], text: { fs: Math.min(fs, strip?.fs ?? 1), at: "front" }, floor: -0.2, kmax: KMAX } };
};

export const slots: SceneBuilder = (ctx) => (ctx.steps[0]!.slots?.layout === "stack" ? tower : ring)(ctx);
