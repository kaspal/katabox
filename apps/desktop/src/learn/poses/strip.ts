// A named strip of small cells (a queue, a visit order, answers) that wraps onto more lines
// instead of running off the screen. Used under trees, graphs, tables and boards.
import type { AuxRow, Item, Role, SlotsData, TracerDef } from "../engine/types";
import { fitText, len, maxOf, rowName, topFor, tray, type SceneContext } from "./common";
import { paint } from "./families";
import type { Box, Piece, Pin, Tag } from "@katabox/stage/canvas";
import { pinsOf, textOf } from "./row";

export const CELL = 1.0;
const LINE = 1.75;
/** Room above the first line for the strip's name, in world units. */
const HEAD = 0.95;

export type StripData = { label: AuxRow["label"]; cells: readonly (Item | null)[]; roles?: Record<number, Role>; pointers?: SlotsData["pointers"] };
export type StripPlan = { per: number; lines: number; fs: number; cell: number; height: number; line: number; deep: number };

/** Sizes a strip for a whole run: `width` is how wide it may get, in world units. A tight
 * strip has its lines close together (many results, no pointers). Seen from a corner, long
 * texts need deeper cells, or they would hang over the edges. */
export function planStrip(all: readonly (StripData | undefined)[], width: number, tight = false, corner = false): StripPlan | null {
  const used = all.filter((d): d is StripData => !!d);
  if (used.length === 0) return null;
  const chars = maxOf(used.map((d) => maxOf(d.cells.map((c) => (c ? len(textOf(c)) : 0)))), 1);
  const most = maxOf(used.map((d) => d.cells.length), 1);
  // Seen from a corner the top is a diamond: the cell is as wide and as deep as its text needs.
  const small = corner ? (chars > 4 ? 0.42 : 0.46) : 0.5, square = corner ? topFor(chars, small) + 0.04 : 0;
  const cell = Math.max(CELL, chars * 0.6 * 0.44 + 0.3, square + 0.16);
  const per = Math.max(1, Math.min(most, Math.floor(width / cell)));
  const lines = Math.ceil(most / per);
  const deep = Math.max(0.8, square), more = deep - 0.8, line = (tight ? 1.06 : LINE) + more;
  return { per, lines, line, cell, deep, fs: fitText(chars, cell - 0.16, small), height: HEAD + (lines - 1) * line + (tight ? 1.2 : LINE) + more };
}

/** Where a strip in front of a row starts: moved right as far as the isometric view shifts
 * things in front to the left, so the two stay together there. */
export function stripAt(plan: StripPlan | null, x0: number, x1: number, y: number): { x: number; box: Box[] } {
  if (!plan) return { x: x0, box: [] };
  const w = plan.per * plan.cell, x = x0 + Math.max(0, Math.min(y, x1 - x0 - w));
  return { x, box: [[x - 0.1, x + w + 0.1, y, y + plan.height, -0.2, 0.5]] };
}

/** Puts a strip's name in front of it, for scenes whose row numbers run right above it. */
export const nameInFront = (tags: Tag[], plan: StripPlan | null, y0: number): Tag[] => tags.map((g) => ({ ...g, y: y0 + (plan?.height ?? 0) - 0.35, z: -0.2, side: "below" as const, gap: 9 }));

export function drawStrip(ctx: SceneContext, data: StripData | undefined, plan: StripPlan | null, key: string, x0: number, y0: number, name?: string): { pieces: Record<string, Piece>; tags: Tag[]; pins: Pin[]; at: (k: number) => [number, number] } {
  const pieces: Record<string, Piece> = {}, tags: Tag[] = [];
  const at = (k: number): [number, number] => [x0 + ((k % (plan?.per ?? 1)) + 0.5) * (plan?.cell ?? 1), y0 + HEAD + Math.floor(k / (plan?.per ?? 1)) * (plan?.line ?? LINE) + (plan?.deep ?? 0.8) / 2 + 0.125];
  if (!data || !plan) return { pieces, tags, pins: [], at };
  const def: TracerDef = ctx.def;
  const n = data.cells.length;
  // An empty strip keeps its tray, so it reads as "nothing yet".
  for (let l = 0; l < Math.max(1, Math.ceil(n / plan.per)); l++) {
    const m = Math.max(1, Math.min(plan.per, n - l * plan.per)), y = at(l * plan.per)[1];
    pieces[`${key}t${l}`] = tray(x0 - 0.1, x0 + m * plan.cell + 0.1, y, { d: plan.deep + 0.26, h: 0.2, z: -0.2, r: 0.24, fl: -0.2 });
  }
  const seen = new Map<number, number>();
  data.cells.forEach((c, k) => {
    const [x, y] = at(k);
    if (!c) {
      pieces[`${key}g${k}`] = { x, y, z: 0, w: plan.cell - 0.16, d: plan.deep, h: 0.01, ghost: true, in: 0 };
      return;
    }
    // The same id can come up twice (a node listed again): later ones get their own name.
    const again = seen.get(c.id) ?? 0;
    seen.set(c.id, again + 1);
    pieces[`${key}${c.id}${again ? `_${again}` : ""}`] = { x, y, z: 0, w: plan.cell - 0.16, d: plan.deep, h: 0.36, r: 0.14, t: textOf(c), fs: plan.fs, lt: "top", in: 0.8, ...paint(def, data.roles?.[k]) };
  });
  tags.push(rowName(key, name ?? ctx.words.row(data.label), x0, y0 + HEAD, { z: 0.36, gap: 1 }));
  const pins = data.pointers ? pinsOf(data.pointers, (k) => ({ x: at(k)[0], y: at(k)[1] + plan.deep / 2 + 0.1 }), key) : [];
  return { pieces, tags, pins, at };
}
