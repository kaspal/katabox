// What every scene builder shares. A builder reads the whole run once, fixes the shot (so
// the camera stays calm) and then turns any step into a pose. Nothing here animates.
import type { Role, RowLabel, Step, TracerDef } from "../engine/types";
import type { Family } from "@katabox/stage/canvas";
import { MONO } from "@katabox/stage/canvas";
import type { Box, Callout, Piece, Pose, Shot, Tag } from "@katabox/stage/canvas";

/** Words the scenes print, in the reader's language. */
export type Words = {
  row: (label: RowLabel) => string;
  role: (role: Role) => string;
  /** A short note under a node, such as the edges still coming in. */
  note: (text: string) => string;
  /** Anything else of KataBox's stage texts: "call_stack", "left_run", "notes.red"… */
  stage: (key: string, params?: Record<string, string | number>) => string;
};
export type SceneContext = {
  def: TracerDef;
  steps: readonly Step[];
  words: Words;
  /** Side by side with another topic: values are bars, so progress shows from afar. */
  compare?: boolean;
  /** Rows stand to the right of the drawing instead of below it. */
  beside?: boolean;
};
/** The largest scale, in pixels per unit: a desktop stage is wider than the phone's these
 * builders were drawn for, so the cap is higher here (52 and 50 there). */
/** The angle of tables, graphs and rows of text seen from the front: steep enough for a value
 * to lie inside its tile. */
export const FRONT = 48;
export const KMAX = 78;

export type Scene = {
  shot: Shot;
  pose: (index: number) => Pose;
  /** The same run arranged for a wide pane; `sceneFor` picks the one that shows larger. */
  wide?: () => Scene;
};
export type SceneBuilder = (ctx: SceneContext) => Scene;

/** Distance between neighbours in a row. */
export const S = 1.1;
export const LIFT = 0.34;

export const ROLE_FAMILY: Record<Role, Family> = {
  idle: "sand",
  out: "sand",
  pivot: "violet",
  compare: "orange",
  swap: "red",
  sorted: "green",
  key: "yellow",
};
/** How a role looks on a solid: its colour, and a lift or a fade that says the same. */
export const looks = (role: Role | undefined): Pick<Piece, "f" | "dim"> => ({ f: ROLE_FAMILY[role ?? "idle"], dim: role === "out" ? 1 : 0 });

export const len = (t: string) => [...t].length;
/** The largest font (world units) up to `want` that keeps `chars` inside `w`. */
export const fitText = (chars: number, w: number, want: number) => Math.min(want, (w * 0.92) / (MONO * Math.max(1, chars)));

/** Half the side a square top needs, per unit of font size, when it is seen from a corner
 * and becomes a diamond with upright text on it. */
const inDiamond = (chars: number) => (chars * 0.3 - 0.04 + 0.365 / Math.sin((35.264 * Math.PI) / 180)) * Math.SQRT1_2;
/** The largest font up to `want` on a top of side `w` seen from a corner, and the side that a font needs. */
export const fitTop = (chars: number, w: number, want: number) => Math.min(want, w / 2 / inDiamond(chars));
export const topFor = (chars: number, fs: number) => 2 * fs * inDiamond(chars);

export const maxOf = (xs: Iterable<number>, from = 0) => {
  let m = from;
  for (const x of xs) if (x > m) m = x;
  return m;
};
export const tray = (x0: number, x1: number, y: number, extra: Partial<Piece> = {}): Piece => ({
  x: (x0 + x1) / 2, y, z: -0.34, w: x1 - x0, d: 1.36, h: 0.34, r: 0.3, f: "slab", flat: true, fl: -0.34, in: 0, ...extra,
});

/** The box around a set of floor points, with a margin. */
export function around(points: readonly (readonly [number, number])[], margin: number, z0 = 0, z1 = 0.8): Box | undefined {
  if (points.length === 0) return undefined;
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  return [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...ys) - margin, Math.max(...ys) + margin, z0, z1];
}

const num = (v: unknown): v is number => typeof v === "number";

/** What a comparison says, from the step itself: "82 > 38". */
export const relation = (a: number, b: number) => `${a} ${a < b ? "<" : a > b ? ">" : "="} ${b}`;

/** A short role name as a callout, when nothing better can be said. */
export function roleCall(words: Words, role: Role, at: string): Callout | null {
  const t = words.role(role);
  const tone = role === "pivot" ? "p" : role === "sorted" ? "i" : role === "key" ? "n" : "j";
  return len(t) <= 26 ? { at, t: t.charAt(0).toLowerCase() + t.slice(1), c: tone, weak: true } : null;
}

export const targetOf = (step: Step): number | null => {
  const v = step.vars["target"];
  return num(v) ? v : null;
};
/** A long name on two lines, broken at the space nearest to its middle. */
function twoLines(t: string): string {
  if (len(t) <= 38) return t;
  const mid = t.length / 2, spaces = [...t.matchAll(/ /g)].map((m) => m.index).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
  return spaces.length ? `${t.slice(0, spaces[0])}\n${t.slice(spaces[0]! + 1)}` : t;
}
export const rowName = (id: string, t: string, x: number, y: number, extra: Partial<Tag> = {}): Tag => ({ id, t: twoLines(t), x, y, z: 0.8, side: "over", gap: 3, size: 12, loose: true, ...extra });
