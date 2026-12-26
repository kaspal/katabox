// Scene kind → builder (ADR 0049). The builders were copied from KataBox Mobile 5c1f2fb and
// are kept here from now on, next to the tracers they read: a run of snapshots and a few
// words in, one `Shot` and a pose per step out. Pure: no React, no i18next, no animation.
import { boxesOf, fit, padsFor, type Rect, type Shot, type Viewport } from "@katabox/stage/canvas";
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
export const hasPoses = (def: Pick<TracerDef, "scene">): boolean => def.scene in BUILDERS;

/** The scene of one run; each pose is built once. */
export function sceneOf(def: TracerDef, steps: readonly Step[], words: Words): Scene {
  const build = BUILDERS[def.scene];
  if (!build) throw new Error(`no poses for scene "${def.scene}"`);
  return remember(build({ def, steps, words }));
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

/** The arrangement of a scene for a stage of this size: the wide one where it shows clearly
 * larger. Judged over both views, so switching the view never moves things about. */
export function sceneFor(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  const other = scene.wide?.();
  if (!other || !view.w) return scene;
  const size = (shot: Shot) => [0, 1].reduce((sum, v) => sum + fit(shot, boxesOf(shot), undefined, { ...view, pad: padsFor(shot, view, keepOut, v) }, v).fit, 0);
  return size(other.shot) > size(scene.shot) * 1.12 ? other : scene;
}
export type { Scene, Words };
