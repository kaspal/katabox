// Scene kind → builder (ADR 0049). The builders were copied from KataBox Mobile 5c1f2fb and
// are kept here from now on, next to the tracers they read: a run of snapshots and a few
// words in, one `Shot` and a pose per step out. Pure: no React, no i18next, no animation.
import type { SceneKind, Step, TracerDef } from "../engine/types";
import { bars } from "./bars";
import { bits } from "./bits";
import { board } from "./board";
import { KMAX, type Scene, type SceneBuilder, type Words } from "./common";
import { decision } from "./decision";
import { dp } from "./dp";
import { graph } from "./graph";
import { grid } from "./grid";
import { growth } from "./growth";
import { hanoi } from "./hanoi";
import { bitsArray, hash } from "./hash";
import { heap } from "./heap";
import { list } from "./list";
import { plane } from "./plane";
import { recursion } from "./recursion";
import { relations } from "./relations";
import { rowScene } from "./row";
import { array, buckets, merge, monostack } from "./rows";
import { slots } from "./slots";
import { string } from "./string";
import { timeline } from "./timeline";
import { tree } from "./tree";

export const BUILDERS: Record<SceneKind, SceneBuilder> = {
  bars, tree, grid,
  array, merge, buckets, monostack, slots, list, hash, "bits-array": bitsArray, bits, growth, hanoi,
  heap, graph, dp, string, timeline, board, recursion, decision, plane, relations,
};

/** Side by side there is room for one row only: values waiting in a bucket or a buffer
 * keep their place in it, faded, and those being compared there are marked in the row. */
const inRow = (s: Step): Step => {
  if (!s.buckets && !s.aux) return s;
  const { hidden, aux, ...rest } = s, away = new Set(hidden ?? []), roles = { ...s.roles };
  s.items.forEach((it, p) => {
    if (!away.has(it.id)) return;
    const k = aux ? aux.cells.findIndex((c) => c?.id === it.id) : -1, role = aux?.roles?.[k];
    roles[p] = role && role !== "idle" ? role : "out";
  });
  return { ...rest, roles };
};

/** The scene of one run; each pose is built once. `compare`: beside another topic, where all
 * sorts are bars, so their progress shows from afar. */
export function sceneOf(def: TracerDef, steps: readonly Step[], words: Words, compare = false): Scene {
  if (compare && def.compareGroup === "sort") return remember(rowScene({ def, steps: steps.map(inRow), words, compare }, { bars: true }));
  return remember(BUILDERS[def.scene]({ def, steps, words, compare }));
}
function remember(scene: Scene): Scene {
  const poses = new Map<number, ReturnType<Scene["pose"]>>();
  const { wide } = scene;
  let other: Scene | undefined;
  return {
    shot: { ...scene.shot, kmax: scene.shot.kmax ?? KMAX },
    pose: (k) => {
      let p = poses.get(k);
      if (!p) poses.set(k, (p = scene.pose(k)));
      return p;
    },
    ...(wide ? { wide: () => (other ??= remember(wide())) } : {}),
  };
}

export { sceneFor } from "./arrange";
export type { Scene, Words };
