// The decisions of a search as an outline: one line per call, indented by depth. Only part
// of it fits, so the calls that lead to the current one always stay, and the most recent
// lines fill the rest.
import type { DecisionData, Role } from "../engine/types";
import type { Line, Piece } from "@katabox/stage/canvas";
import { len, maxOf, type SceneContext } from "./common";
import { paint } from "./families";

export const OUT_LINE = 0.92;
const IN = 0.5, FS = 0.46;
const MARK: Partial<Record<Role, string>> = { sorted: "\u2713 ", out: "\u2715 " };

export type OutlinePlan = { rows: number; width: number; height: number; fs: number };
export function planOutline(all: readonly (DecisionData | undefined)[], most: number): OutlinePlan {
  const longest = maxOf(all.map((d) => maxOf((d?.lines ?? []).map((l) => l.depth * IN + (len(l.text) + 2) * 0.6 * FS + 0.35))), 1.5);
  const rows = Math.min(most, maxOf(all.map((d) => d?.lines.length ?? 0), 1));
  return { rows, width: longest, height: rows * OUT_LINE, fs: FS };
}

/** Which lines are shown: the way to the current one, and what came just before it. */
export function outlineRows(d: DecisionData, rows: number): number[] {
  const last = d.lines.length - 1, cur = Math.max(0, Math.min(last, d.current ?? last)), keep = new Set<number>([cur]);
  for (let k = cur, depth = d.lines[cur]?.depth ?? 0; k >= 0 && depth > 0; k--) {
    if (d.lines[k]!.depth < depth) {
      keep.add(k);
      depth = d.lines[k]!.depth;
    }
  }
  // Too deep for the space: the nearest calls win, and the first one stays.
  const path = [...keep].sort((a, b) => a - b);
  const out = new Set(path.length > rows ? [path[0]!, ...path.slice(path.length - rows + 1)] : path);
  // A line only comes with the calls above it; alone it would hang from nothing.
  const add = (k: number): boolean => {
    const need: number[] = [];
    for (let q = k, depth = Infinity; q >= 0 && depth > 0; q--) {
      const at = d.lines[q]!.depth;
      if (at >= depth) continue;
      depth = at;
      if (!out.has(q)) need.push(q);
    }
    if (out.size + need.length > rows) return false;
    for (const q of need) out.add(q);
    return true;
  };
  if (cur < last) add(cur + 1);
  for (let k = cur - 1; k >= 0 && add(k); k--);
  for (let k = last; k > cur && add(k); k--);
  return [...out].sort((a, b) => a - b);
}

export function drawOutline(ctx: SceneContext, d: DecisionData | undefined, plan: OutlinePlan, x0: number, y0: number): { pieces: Record<string, Piece>; lines: Line[]; current: string | null } {
  const pieces: Record<string, Piece> = {}, lines: Line[] = [];
  if (!d || d.lines.length === 0) return { pieces, lines, current: null };
  const shown = outlineRows(d, plan.rows), y = (row: number) => y0 + (row + 0.5) * OUT_LINE;
  shown.forEach((k, row) => {
    const l = d.lines[k]!, now = k === d.current, role = l.role ?? "idle", t = (MARK[role] ?? "") + l.text;
    const w = len(t) * 0.6 * plan.fs + 0.35, x = x0 + l.depth * IN;
    pieces[`o${k}`] = { x: x + w / 2, y: y(row), z: now ? 0.14 : 0, fl: 0, w, d: 0.7, r: 0.18, h: 0.3, t, left: true, fs: plan.fs, lt: "top", in: 0, ...paint(ctx.def, role), ...(now && role === "idle" ? { f: "yellow" as const } : {}) };
    for (let q = row - 1; q >= 0; q--) {
      const p = d.lines[shown[q]!]!;
      if (p.depth >= l.depth) continue;
      if (p.depth === l.depth - 1) lines.push({ id: `o${k}`, pts: [[x - IN + 0.22, y(q), 0.02], [x - IN + 0.22, y(row), 0.02], [x + 0.1, y(row), 0.02]], c: "muted", w: 1.6, under: true });
      break;
    }
  });
  return { pieces, lines, current: d.current === null || d.current === undefined ? null : `o${d.current}` };
}
