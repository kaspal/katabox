// A large picture has words at its left (`data-side`). The scene stands right of them; its
// labels may stick out of it, so it moves over by what they need (as far as all of it stays
// in the picture), and a label that still has no place is left out: nothing lies on the words.
// The picture always shows its whole scene: where that needs values too small to read, they
// are left out.
import { planOf, type View, type Viewport } from "@katabox/stage/canvas";
import { sceneFor } from "../poses/arrange";
import type { Scene } from "../poses/common";

const GAP = 8, SAMPLES = 20, SHARE = 0.25;
/** The labels of step `k`: where the leftmost of each kind starts. */
function lefts(scene: Scene, k: number, view: Viewport, v: View) {
  const { pose, shot } = sceneFor(scene, view, []), plan = planOf(pose(k), shot, view, []), at: Partial<Record<string, number>> = {};
  for (const l of (v === "2d" || shot.only2d ? plan.flat : plan.iso).labels.values()) if (!l.hidden) at[l.kind] = Math.min(at[l.kind] ?? Infinity, l.anchor[0] + l.off[0] - l.w / 2);
  return at;
}

/** The whole scene is in the picture. */
const whole = (scene: Scene, k: number, view: Viewport, v: View) => {
  const { pose, shot } = sceneFor(scene, view, []);
  return planOf(pose(k), shot, view, []).cams[v === "2d" || shot.only2d ? "flat" : "iso"].whole;
};

/** The scene may shrink its text; `sceneFor` leaves out what gets too small. */
const shrunk = (scene: Scene): Scene => ({ ...scene, shot: { ...scene.shot, text: null }, ...(scene.wide && { wide: () => { const w = scene.wide!(); return w && shrunk(w); } }) });

export function beside(full: Scene, steps: number, box: { w: number; h: number }, pad: Viewport["pad"], side: number, v: View): { scene: Scene; pad: Viewport["pad"] } {
  if (!side || !box.w || steps < 1) return { scene: full, pad };
  const scene = whole(full, steps - 1, { ...box, pad }, v) ? full : shrunk(full);
  let left = Infinity;
  const every = Math.max(1, Math.ceil(steps / SAMPLES)), first = { ...box, pad };
  for (let k = steps - 1; k >= 0; k -= every) left = Math.min(left, ...(Object.values(lefts(scene, k, first, v)) as number[]));
  const over = Math.min(Math.max(0, side + GAP - left), (box.w - side) * SHARE);
  const moved = (by: number): Viewport => ({ ...box, pad: [pad[0], pad[1], pad[2], Math.ceil(pad[3] + by)] });
  const view = (over > 0 && [over, over / 2].map(moved).find((x) => whole(scene, steps - 1, x, v))) || first;
  const clear = (s: Scene): Scene => {
    const poses = new Map<number, ReturnType<Scene["pose"]>>();
    return {
      ...s,
      ...(s.wide && { wide: () => { const w = s.wide!(); return w && clear(w); } }),
      pose: (k) => {
        if (!poses.has(k)) {
          const at = lefts({ ...s, wide: undefined }, k, view, v), out = (kind: string) => (at[kind] ?? Infinity) < side;
          poses.set(k, { ...s.pose(k), ...(out("call") && { call: undefined }), ...(out("tag") && { tags: undefined }), ...(out("pin") && { pins: undefined }) });
        }
        return poses.get(k)!;
      },
    };
  };
  return { scene: clear(scene), pad: view.pad };
}
