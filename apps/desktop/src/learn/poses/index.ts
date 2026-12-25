// Scene kind → builder (ADR 0049). The builders were copied from KataBox Mobile 5c1f2fb and
// are kept here from now on, next to the tracers they read: a run of snapshots and a few
// words in, one `Shot` and a pose per step out. Pure: no React, no i18next, no animation.
import type { SceneKind, Step, TracerDef } from "../engine/types";
import { bars } from "./bars";
import type { Scene, SceneBuilder, Words } from "./common";
import { grid } from "./grid";
import { tree } from "./tree";

export const BUILDERS: Partial<Record<SceneKind, SceneBuilder>> = { bars, tree, grid };
export const hasPoses = (def: Pick<TracerDef, "scene">): boolean => def.scene in BUILDERS;

/** The scene of one run; each pose is built once. */
export function sceneOf(def: TracerDef, steps: readonly Step[], words: Words): Scene {
  const build = BUILDERS[def.scene];
  if (!build) throw new Error(`no poses for scene "${def.scene}"`);
  const scene = build({ def, steps, words });
  const poses = new Map<number, ReturnType<Scene["pose"]>>();
  return {
    shot: scene.shot,
    pose: (k) => {
      let p = poses.get(k);
      if (!p) poses.set(k, (p = scene.pose(k)));
      return p;
    },
  };
}
export type { Scene, Words };
