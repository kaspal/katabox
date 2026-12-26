// Rows of values on a tray: the main row of arrays, sorts, merges and stacks, plus an
// optional second row in front of it (a merge buffer, prefix sums, answers).
import type { Item, Pointer, Role, Step } from "../engine/types";
import { drawStrip, planStrip, stripAt, type StripData } from "./strip";
import type { Box, Callout, Piece, Pin, Pose, Tag } from "@katabox/stage/canvas";
import { KMAX, around, fitText, LIFT, len, looks, maxOf, relation, ROLE_FAMILY, roleCall, rowName, S, targetOf, tray, type Scene, type SceneContext } from "./common";

export const textOf = (it: Item) => it.text ?? String(it.value);
const roleAt = (step: Step, p: number): Role => step.roles[p] ?? "idle";

/** Pointers as pins under their place; one that names an ending such as n stays put. */
export function pinsOf(pointers: readonly Pointer[], place: (at: number) => { x: number; y: number; z?: number }, prefix = ""): Pin[] {
  return pointers.map((p) => ({ id: prefix + p.label, ...place(p.at), t: p.label, c: p.tone === "pivot" ? "p" : p.tone === "key" ? "n" : p.tone }));
}

export type RowOptions = {
  /** Values as bars of different heights, seen from the front in 2D. */
  bars?: boolean;
  /** A strip of small cells in front of the rows (a stack, answers). */
  strip?: (step: Step) => StripData | undefined;
};

/** What a row's comparison compares, as text on the value being looked at. */
export function rowCall(ctx: SceneContext, step: Step, index: number): Callout | null {
  const at = (role: Role) => Object.entries(step.roles).filter(([, r]) => r === role).map(([p]) => Number(p)).filter((p) => p < step.items.length);
  const hidden = new Set(step.hidden ?? []);
  const v = (p: number) => step.items[p]!.value;
  const id = (p: number) => `c${step.items[p]!.id}`;
  if (step.items.some((it) => it.text)) return null;
  // Two searches where two lit values are not compared with each other.
  const { total, mid } = step.vars;
  if (ctx.def.id === "binary-search-answer") return typeof mid === "number" && step.items.length ? { at: id(0), t: `mid = ${mid}`, c: "n" } : null;
  const compared = at("compare").filter((p) => !hidden.has(step.items[p]!.id));
  if (compared.length === 2) {
    const [a, b] = compared as [number, number];
    if (ctx.def.id === "two-pointers" && typeof total === "number") return { at: id(a), t: `${v(a)} + ${v(b)} = ${total}` };
    return { at: id(a), t: relation(v(a), v(b)) };
  }
  if (compared.length === 1) {
    const c = compared[0]!;
    if (step.lifted !== null && step.lifted !== c) return { at: id(c), t: relation(v(c), v(step.lifted)) };
    const pivot = at("pivot")[0];
    const target = targetOf(step);
    const pv = step.vars["pivot"];
    if (typeof pv === "number") return { at: id(c), t: relation(v(c), pv) };
    if (target !== null && ctx.def.compareGroup === "find") return { at: id(c), t: relation(v(c), target) };
    if (pivot !== undefined && pivot !== c && ctx.def.subject === "sorting") return { at: id(c), t: relation(v(c), v(pivot)) };
    return roleCall(ctx.words, "compare", id(c));
  }
  if (step.lifted !== null) return { at: id(step.lifted), t: `${ctx.words.role("key").toLowerCase()} ${v(step.lifted)}`, c: "n" };
  // The root of a heap has the pivot's colour, but it is no pivot.
  const pivot = ctx.def.id === "heap-sort" ? [] : at("pivot"), goal = targetOf(step);
  // Doubling stops at a value that is compared, not at a middle.
  if (step.narration.key === "exponential-search.stop" && pivot.length === 1 && goal !== null) return { at: id(pivot[0]!), t: relation(v(pivot[0]!), goal) };
  if (pivot.length === 1 && index > 0 && at("swap").length === 0 && !step.pointers.some((p) => p.tone === "pivot")) return roleCall(ctx.words, "pivot", id(pivot[0]!));
  const done = at("sorted");
  if (done.length === 1 && ctx.def.compareGroup === "find") return roleCall(ctx.words, "sorted", id(done[0]!));
  return null;
}

const pointedAt = (steps: readonly Step[]) => steps.some((s) => s.pointers.length > 0);

export function rowScene(ctx: SceneContext, o: RowOptions = {}): Scene & { width: number; y2: number; fs: number } {
  const { steps, def, words } = ctx;
  const n = maxOf(steps.map((s) => Math.max(s.items.length, s.capacity ?? 0)), 1);
  const aux = steps.some((s) => s.aux);
  const auxEnd = maxOf(steps.map((s) => (s.aux ? s.aux.cells.length + (s.aux.offset ?? 0) : 0)));
  const auxStart = Math.min(0, ...steps.map((s) => s.aux?.offset ?? 0));
  const left = Math.min(0, auxStart), right = Math.max(n, auxEnd) - 1;
  const maxV = maxOf(steps[0]!.items.map((it) => it.value), 1);
  const longest = (list: Iterable<Item | null>) => maxOf([...list].map((it) => (it ? len(textOf(it)) : 0)), 1);
  const chars = maxOf(steps.map((s) => longest(s.items)));
  const auxChars = maxOf(steps.map((s) => (s.aux ? longest(s.aux.cells) : 0)));
  const want = right - left > 11 ? 0.62 : right - left > 8 ? 0.56 : 0.5;
  const fs = fitText(chars, chars > 2 ? 0.78 : 0.86, want), fsAux = fitText(auxChars, auxChars > 2 ? 0.78 : 0.86, want);
  const lifts = !!def.lifts, rolls = def.id === "rolling-hash";
  const auxY = o.bars ? 1.6 : rolls ? 2.05 : steps.some((s) => s.pointers.length) ? 3.4 : 2.7;
  const tall = o.bars ? 2.7 : lifts ? 1.75 : 1.2;
  const height = (v: number) => (o.bars ? 0.62 + (1.9 * Math.max(0, v)) / maxV : 0.8);
  const rowsEnd = aux ? auxY + (o.strip ? 1.9 : 1.2) : pointedAt(steps) ? 1.5 : 0.7;
  /** The second row is named in front of it: behind it there is no room. */
  const named = !o.bars && (rolls || !!o.strip || def.scene === "merge" || def.id === "prefix-sums");
  const plan = o.strip ? planStrip(steps.map(o.strip), (right - left) * S + 1.2, false, true) : null;
  const front = plan ? rowsEnd + 0.35 + plan.height : aux ? auxY + (named ? 1.6 : 0.7) : 0.7;
  const x0 = left * S - 0.75, x1 = right * S + 0.75;
  const box: Box = [x0, x1, -0.7, front, -0.34, tall];
  const lie = stripAt(plan, x0, x1, rowsEnd + 0.35);
  const parts: Box[] = [[-0.75, (n - 1) * S + 0.75, -0.7, 0.7, -0.34, tall], ...(aux ? [[auxStart * S - 0.75, (auxEnd - 1) * S + 0.75, auxY - 0.7, auxY + (named ? 1.6 : 0.7), -0.34, 0.9] as Box] : []), ...lie.box];
  const pointed = maxOf(steps.map((s) => s.pointers.length)) > 0;

  const pose = (index: number): Pose => {
    const step = steps[index]!;
    const pieces: Record<string, Piece> = {};
    const tags: Tag[] = [];
    const hidden = new Set(step.hidden ?? []);
    const shared = step.hidden !== undefined;
    const slots = Math.max(step.items.length, step.capacity ?? 0);
    const points: [number, number][] = [];
    if (slots) pieces["tray"] = tray(-0.71, (slots - 1) * S + 0.71, 0);

    if (step.window) {
      const [a, b] = step.window;
      pieces["window"] = { x: ((a + b) / 2) * S, y: 0, z: 0, w: (b - a) * S + 1.06, d: 1.16, h: 0.07, r: 0.24, f: "blue", flat: true, fl: 0, ns: true, in: 0 };
      points.push([a * S, 0], [b * S, 0]);
    }
    step.runs?.forEach(([a, b], k) => {
      pieces[`run${k}`] = { x: ((a + b) / 2) * S, y: 0, z: 0, w: (b - a) * S + 1.04, d: 1.14, h: 0.07, r: 0.24, f: k ? "yellow" : "blue", flat: true, fl: 0, ns: true, in: 0 };
      if (!ctx.compare) tags.push({ id: `run${k}`, x: ((a + b) / 2) * S, y: -0.68, z: 0, t: words.stage(k ? "right_run" : "left_run"), side: "above", gap: o.bars ? 40 : 6, bold: true, tone: k ? "j" : "n", loose: true });
    });

    step.items.forEach((it, p) => {
      const role = roleAt(step, p);
      const away = hidden.has(it.id), up = step.lifted === p;
      if (away || up) pieces[`gap${p}`] = { x: p * S, y: 0, z: 0, h: 0.01, ghost: true, in: 0 };
      if (away) return;
      const on = (step.window && p >= step.window[0] && p <= step.window[1]) || step.runs?.some(([a, b]) => p >= a && p <= b);
      const base = on ? 0.07 : 0;
      pieces[`c${it.id}`] = {
        x: p * S, y: 0, fl: base,
        z: up ? base + (o.bars ? 0.5 : 0.95) : role === "compare" ? base + LIFT : base,
        h: height(it.value),
        t: textOf(it), fs: o.bars ? Math.min(fs, 0.46) : fs,
        ...(o.bars ? { lh: 0.3 } : {}),
        ...looks(role),
      };
      if (role !== "idle" && role !== "out" && role !== "sorted") points.push([p * S, 0]);
    });
    for (let p = step.items.length; p < slots; p++) pieces[`gap${p}`] = { x: p * S, y: 0, z: 0, h: 0.01, ghost: true, in: 0 };

    if (step.aux) {
      const off = step.aux.offset ?? 0, m = step.aux.cells.length;
      if (m === 0 && !named && !o.bars) pieces["agap0"] = { x: off * S, y: auxY, z: 0, h: 0.01, ghost: true, in: 0 };
      if (m) pieces["aux"] = tray(off * S - 0.71, (off + m - 1) * S + 0.71, auxY);
      step.aux.cells.forEach((c, k) => {
        const x = (off + k) * S, role = step.aux!.roles?.[k] ?? "idle";
        if (!c) {
          pieces[`agap${k}`] = { x, y: auxY, z: 0, h: 0.01, ghost: true, in: 0 };
          return;
        }
        pieces[shared ? `c${c.id}` : `x${c.id}`] = {
          x, y: auxY, z: role === "compare" ? LIFT : 0, fl: 0, h: shared ? height(c.value) : 0.6,
          t: textOf(c), fs: shared && o.bars ? Math.min(fs, 0.46) : shared ? fs : fsAux, ...(o.bars && shared ? { lh: 0.3 } : {}), ...looks(role),
        };
        if (role !== "idle" && role !== "out" && role !== "sorted") points.push([x, auxY]);
      });
      // Seen from a corner, a name behind this row would lie among the values of the one before.
      if (named) {
        if (m) tags.push(rowName("aux", words.row(step.aux.label), off * S, auxY + 1.02, { z: -0.34, side: "below", gap: 9 }));
      } else if (!o.bars) tags.push(rowName("aux", words.row(step.aux.label), off * S - 0.6, auxY - 0.76, { z: 0 }));
      if (m && !o.bars) for (let k = 0; k < m; k++) tags.push({ id: `ai${k}`, x: (off + k) * S, y: auxY + 0.68, z: -0.17, t: String(k), side: "edge", weak: true, size: 11 });
    }
    if (!ctx.compare) for (let p = 0; p < slots; p++) tags.push({ id: `i${p}`, x: p * S, y: 0.68, z: -0.17, t: String(p), side: "edge", weak: true, size: 11 });
    const pins = ctx.compare ? [] : pinsOf(step.pointers, (at) => ({ x: at * S, y: 0.68, z: o.bars ? -0.3 : 0 }));
    for (const p of step.pointers) points.push([p.at * S, 0]);
    if (plan) {
      const s = drawStrip(ctx, o.strip!(step), plan, "s", lie.x, rowsEnd + 0.35);
      Object.assign(pieces, s.pieces);
      tags.push(...s.tags);
      pins.push(...s.pins);
    }
    return { pieces, pins, tags, call: ctx.compare ? null : rowCall(ctx, step, index), focus: around(points, 1) };
  };
  const text = Math.min(o.bars ? Math.min(fs, 0.46) : fs, aux ? fsAux : 1, plan?.fs ?? 1);
  return {
    pose, width: right - left, y2: front, fs,
    shot: {
      box, parts, flat: o.bars ? "front" : "top", yaw: 45,
      room: ctx.compare ? [8, 0, 8, 0] : [36, 0, pointed ? (plan ? 16 : named ? 8 : aux ? 16 : def.id === "selection-sort" ? 68 : 44) : 18, rolls ? 30 : 0],
      text: ctx.compare ? null : { fs: text, at: "front" }, floor: -0.34, kmax: ctx.compare ? 60 : KMAX,
    },
  };
}
export { ROLE_FAMILY };
