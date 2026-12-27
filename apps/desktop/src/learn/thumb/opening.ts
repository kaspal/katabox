// Where a large picture opens: some runs start with an empty floor (a tree before its first
// insert, the growth curves before their first shape), and the first page a new user sees
// must not look broken. The lesson itself still starts at its first step.
import type { Step } from "../engine/types";
import type { Scene } from "../poses/common";

const solid = (scene: Scene, k: number) => Object.values(scene.pose(k).pieces).filter((p) => !p.ghost).length;

/** The first step, up to `end`, that shows a third of what the picture rests on; for the
 * growth curves, the first with all six shapes. */
export function opening(scene: Scene, steps: readonly Step[], end: number): number {
  const growth = steps.some((s) => s.chart);
  const least = solid(scene, end) / 3;
  for (let k = 0; k < end; k++) if (growth ? (steps[k]!.chart?.shown ?? 0) >= 6 : solid(scene, k) >= least) return k;
  return end;
}
