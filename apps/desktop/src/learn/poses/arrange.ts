// Which arrangement of a scene a stage of this size shows. Also used by the debugger's
// drawings, which do not need the topics' builders.
import { boxesOf, fit, padsFor, type Rect, type Shot, type Viewport } from "@katabox/stage/canvas";
import type { Scene } from "./common";

/** The arrangement of a scene for a stage of this size: the wide one where it shows clearly
 * larger. Judged over both views, so switching the view never moves things about. */
export function sceneFor(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  const other = scene.wide?.();
  if (!other || !view.w) return scene;
  const size = (shot: Shot) => [0, 1].reduce((sum, v) => sum + fit(shot, boxesOf(shot), undefined, { ...view, pad: padsFor(shot, view, keepOut, v) }, v).fit, 0);
  return size(other.shot) > size(scene.shot) * 1.12 ? other : scene;
}
