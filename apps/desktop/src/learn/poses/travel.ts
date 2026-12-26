// How pieces get from one pose to the next, for any two poses (also when stepping back or
// jumping): in a swap one block arcs over the row while the other passes in front, so
// both can be followed.
import { swapMs } from "@katabox/stage/canvas";
import type { Piece, Pose } from "@katabox/stage/canvas";

export function travel(from: Pose | null, to: Pose): Pose {
  if (!from) return enter(to);
  const pieces = { ...to.pieces };
  const right: string[] = [], left: string[] = [], still: Piece[] = [];
  let far = 0, tall = 0.8;
  for (const [id, b] of Object.entries(to.pieces)) {
    const a = from.pieces[id];
    if (!a || b.flat || b.ghost) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    if (Math.abs(dy) > 0.6) {
      // Between rows (into a buffer or a bucket): a small jump over what stands there.
      pieces[id] = { ...b, hop: 0.7 };
      far = Math.max(far, Math.hypot(dx, dy));
    } else if (Math.abs(dx) > 0.5 && Math.abs(dy) < 0.05) (dx > 0 ? right : left).push(id);
    else still.push(b);
  }
  const crossing = left.length > 0 && right.length > 0;
  for (const id of [...left, ...right]) {
    const a = from.pieces[id]!, b = to.pieces[id]!;
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
    const passed = still.filter((p) => p.x > x0 && p.x < x1 && Math.abs(p.y - b.y) < 0.4);
    for (const p of [...passed, a]) tall = Math.max(tall, p.h ?? 0.8);
    if ((a.z ?? 0) > 0.8 && (b.z ?? 0) > 0.8) continue; // already carried above the row
    if (crossing && right.includes(id)) pieces[id] = { ...b, lane: 1.12 };
    else if (crossing || passed.length > 0) pieces[id] = { ...b, hop: tall + 0.5 };
    if (crossing || passed.length > 0) far = Math.max(far, x1 - x0);
  }
  return far > 0 ? { ...to, pieces, mv: swapMs(far) } : { ...to, pieces };
}

/** The first pose of a run: blocks drop in one after another. */
export function enter(to: Pose): Pose {
  const ids = Object.keys(to.pieces).filter((id) => !to.pieces[id]!.flat && !to.pieces[id]!.ghost);
  const gap = Math.min(70, 560 / Math.max(1, ids.length));
  const pieces = { ...to.pieces };
  ids.forEach((id, k) => (pieces[id] = { ...pieces[id]!, dl: k * gap, du: 480 }));
  return { ...to, pieces };
}
