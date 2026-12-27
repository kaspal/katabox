// The map of what you know (ADR 0052): one place per Learn subject, one building per topic.
// Pure: where the places stand in a pane, how a topic looks, and the scene. The names stand
// under their places, so the places are laid out for the pane's size and the names' length.
import { boxesOf, fit, type Box, type Family, type Piece, type Pose, type Rect, type Shot, type Tag, type Viewport } from "@katabox/stage/canvas";
import type { TopicProgress } from "@/bindings";
import type { Scene } from "@/learn/poses/common";

export type Building = { id: string; state: TopicProgress; /** Not what the map shows now (another way to colour it). */ dim?: boolean; /** The one just added while the map grows, or the one pointed at in the list. */ lit?: boolean };
export type Place = { id: string; name: string; count: string; topics: Building[] };
/** The colour and the height say the same: the higher, the better you know it. */
export const LOOK: Record<TopicProgress, { family: Family; h: number }> = {
  to_come: { family: "sand", h: 0.14 },
  watched: { family: "blue", h: 0.6 },
  next: { family: "yellow", h: 0.6 },
  rusty: { family: "orange", h: 0.95 },
  solved: { family: "green", h: 1.15 },
};

const STEP = 1.02, EDGE = 0.6, SLAB = 0.3;
/** Pixels: a name's size and line, its distance from the place, and a character's width. */
export const NAME = 14, LINE = 17.5, UNDER = 7, CHAR = 0.62 * NAME;
/** The stage's isometric camera: how the floor's two directions show on screen. */
const C = Math.SQRT1_2, TILT = Math.sin((35.264 * Math.PI) / 180), RISE = Math.cos((35.264 * Math.PI) / 180);
const TOP = 1.15;

const sizeOf = (n: number) => {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n))), rows = Math.max(1, Math.ceil(n / cols));
  return { cols, rows, w: cols * STEP + EDGE, d: rows * STEP + EDGE };
};

/** The name and its count on as few lines as fit in `px`. */
export function wrapName(name: string, count: string, px: number): string[] {
  const most = Math.max(1, Math.floor(px / CHAR)), lines: string[] = [];
  for (const word of [...name.split(" "), count]) {
    const last = lines.at(-1);
    if (last !== undefined && last.length + 1 + word.length <= most) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

export type Spot = { x: number; y: number; w: number; d: number; cols: number; rows: number; lines: string[] };
export type Layout = { k: number; spots: Spot[]; /** Lines of the last row's names. */ last: number };

/** Places in rows, in the subjects' order, as large as the free room allows. The first row
 * may be shorter: at its right end stands the view switch (`corner` px). */
export function layoutOf(places: readonly Pick<Place, "name" | "count" | "topics">[], aw: number, ah: number, corner = 0): Layout {
  const sizes = places.map((p) => sizeOf(p.topics.length));
  const word = (p: Pick<Place, "name" | "count">) => Math.max(...[...p.name.split(" "), p.count].map((w) => w.length)) * CHAR + 12;
  const roomOf = (r: number) => aw - (r ? 0 : corner);
  let best: Layout = { k: 0, spots: [], last: 1 };
  for (let cols = Math.min(2, places.length); cols <= Math.min(8, places.length); cols++)
    for (const first of new Set([cols, Math.max(1, cols - 1)])) {
      const rows: number[][] = [];
      for (let i = 0; i < places.length; ) {
        const n = rows.length ? cols : first;
        rows.push(places.map((_, k) => k).slice(i, i + n));
        i += n;
      }
      const plan = (k: number) => {
        const out = rows.map((row, r) => {
          const least = row.map((i) => Math.max((sizes[i]!.w + sizes[i]!.d) * C * k + 14, word(places[i]!)));
          const used = least.reduce((a, b) => a + b, 0);
          // What is left over widens every place's room, up to a limit, so names need fewer lines.
          const wide = least.map((w) => w + Math.max(0, Math.min(46, (roomOf(r) - used) / row.length)));
          const half = row.map((i) => ((sizes[i]!.w + sizes[i]!.d) * C * TILT) / 2);
          const up = Math.max(...half.map((h) => (h + (TOP - 0.35) * RISE) * k)), down = Math.max(...half.map((h) => (h + SLAB * RISE) * k));
          const names = row.map((i, c) => wrapName(places[i]!.name, places[i]!.count, wide[c]! - 12));
          return { used, wide, up, down, names, lines: Math.max(...names.map((n) => n.length)) };
        });
        return { rows: out, fits: out.every((o, r) => o.used <= roomOf(r)), h: out.reduce((a, o, r) => a + o.up + o.down + UNDER + o.lines * LINE + (r ? 6 : 0), 0) };
      };
      let lo = 2, hi = 60;
      for (let q = 0; q < 24; q++) {
        const mid = (lo + hi) / 2, p = plan(mid);
        if (p.fits && p.h <= ah) lo = mid;
        else hi = mid;
      }
      if (lo <= best.k * 1.02) continue;
      const p = plan(lo), gap = rows.length > 1 ? Math.max(0, Math.min(26, (ah - p.h) / (rows.length - 1))) : 0;
      const spots: Spot[] = [];
      let y = 0;
      rows.forEach((row, r) => {
        const o = p.rows[r]!, cy = y + o.up;
        let x = (roomOf(r) - o.wide.reduce((a, b) => a + b, 0)) / 2;
        row.forEach((i, c) => {
          // Back from the screen to the floor.
          const u = (x + o.wide[c]! / 2) / lo / C, v = cy / lo / (C * TILT);
          spots.push({ ...sizes[i]!, x: (u + v) / 2, y: (v - u) / 2, lines: o.names[c]! });
          x += o.wide[c]!;
        });
        y = cy + o.down + UNDER + o.lines * LINE + 6 + gap;
      });
      best = { k: lo, spots, last: p.rows.at(-1)!.lines };
    }
  return best;
}

const boxOf = (s: Spot, top = TOP): Box => [s.x - s.w / 2, s.x + s.w / 2, s.y - s.d / 2, s.y + s.d / 2, -SLAB, top];

export type World = { scene: Scene; /** Where each place shows in the pane, its name included. */ spots: Rect[] };

/** The whole map, or the camera at one place (`at`). `call`: words over one topic. */
export function worldOf(places: readonly Place[], view: Viewport & { corner?: number }, at: string | null, call: { topic: string; text: string } | null): World | null {
  if (places.length === 0) return null;
  const [t, r, b, l] = view.pad;
  const plan = layoutOf(places, Math.max(60, view.w - l - r), Math.max(60, view.h - t - b), view.corner);
  const near = places.findIndex((p) => p.id === at);
  const pieces: Record<string, Piece> = {}, tags: Tag[] = [];
  places.forEach((p, i) => {
    const s = plan.spots[i]!;
    pieces[`place-${p.id}`] = { x: s.x, y: s.y, z: -SLAB, w: s.w, d: s.d, h: SLAB, r: 0.4, f: "slab", flat: true, fl: -SLAB, in: 0 };
    p.topics.forEach((topic, j) => {
      const look = LOOK[topic.state], c = j % s.cols, row = Math.floor(j / s.cols);
      pieces[`topic-${topic.id}`] = {
        x: s.x + (c - (s.cols - 1) / 2) * STEP, y: s.y + (row - (s.rows - 1) / 2) * STEP, z: 0,
        w: 0.78, d: 0.78, h: look.h, r: 0.14, f: look.family, dim: topic.dim ? 1 : 0,
        glow: topic.lit || (topic.state === "next" && !topic.dim) ? 0.8 : 0, ns: topic.state === "to_come", in: 0,
      };
    });
    if (near < 0) tags.push({ id: p.id, x: s.x + s.w / 2, y: s.y + s.d / 2, z: -SLAB, t: s.lines.join("\n"), side: "below", gap: UNDER, size: NAME, tone: "ink", bold: true, fixed: true });
  });
  const shot: Shot = near < 0
    ? { box: boxOf(plan.spots[0]!), parts: plan.spots.map((s) => boxOf(s, TOP - 0.35)), flat: "top", yaw: 45, room: [0, 0, UNDER + plan.last * LINE, 0], text: null, kmax: plan.k }
    : { box: boxOf(plan.spots[near]!), parts: [boxOf(plan.spots[near]!)], flat: "top", yaw: 45, room: [24, 16, 8, 16], text: null, kmax: 58 };
  const on = call && places.find((p) => p.topics.some((x) => x.id === call.topic));
  const pose: Pose = { mv: 640, pieces, tags, call: call && on && (near < 0 || on.id === at) ? { at: `topic-${call.topic}`, t: call.text, c: "n" } : null };
  const cam = fit(shot, boxesOf(shot), undefined, view, 0);
  const spots = plan.spots.map((s): Rect => {
    const box = boxOf(s), xs: number[] = [], ys: number[] = [];
    for (let q = 0; q < 8; q++) {
      const [x, y] = cam.project(box[q & 1]!, box[2 + ((q >> 1) & 1)]!, box[4 + ((q >> 2) & 1)]!);
      xs.push(x);
      ys.push(y);
    }
    const words = near < 0 ? UNDER + s.lines.length * LINE : 0, half = near < 0 ? (Math.max(...s.lines.map((x) => x.length)) * CHAR) / 2 : 0, mid = (Math.min(...xs) + Math.max(...xs)) / 2;
    const x0 = Math.min(...xs, mid - half), x1 = Math.max(...xs, mid + half);
    // The back corner's height is empty where the buildings are low: the button ends lower.
    const y0 = Math.min(...ys) + 0.35 * RISE * cam.k, y1 = Math.max(...ys) + words;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  });
  return { scene: { shot, pose: () => pose }, spots };
}
