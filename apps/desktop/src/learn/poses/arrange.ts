// Which arrangement of a scene a stage of this size shows. Also used by the debugger's
// drawings, which do not need the topics' builders.
import { boxesOf, fit, MIN_PX, padsFor, type Piece, type Pose, type Rect, type Shot, type Viewport } from "@katabox/stage/canvas";
import type { Scene } from "./common";

/** The arrangement of a scene for a stage of this size: the wide one where it shows clearly
 * larger. Judged over both views, so switching the view never moves things about. */
export function sceneFor(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  return readable(arranged(scene, view, keepOut), view, keepOut);
}

function arranged(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  const other = scene.wide?.();
  if (!other || !view.w) return scene;
  const size = (shot: Shot) => [0, 1].reduce((sum, v) => sum + fit(shot, boxesOf(shot), undefined, { ...view, pad: padsFor(shot, view, keepOut, v) }, v).fit, 0);
  return size(other.shot) > size(scene.shot) * 1.12 ? other : scene;
}

/** A scene that may shrink its text (`text: null`: Compare, thumbnails, subject pictures)
 * leaves out the values that would be too small to read here. Judged over both views, so
 * none comes or goes when the view turns. */
function readable(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  const { shot } = scene;
  if (shot.text || !view.w) return scene;
  const cams = (shot.only2d ? [1] : [0, 1]).map((v) => fit(shot, boxesOf(shot), undefined, { ...view, pad: padsFor(shot, view, keepOut, v) }, v));
  const px = (p: Piece) => (p.fs ?? 0.5) * Math.min(...cams.map((c) => c.k * (p.lt === "top" || (shot.flat === "top" && c.cp < 0.5) ? 1 : c.cp)));
  const poses = new Map<number, Pose>();
  return {
    ...scene,
    pose: (k) => {
      let pose = poses.get(k);
      if (!pose) {
        const all = scene.pose(k);
        poses.set(k, (pose = { ...all, pieces: Object.fromEntries(Object.entries(all.pieces).map(([id, p]) => [id, p.t && px(p) < MIN_PX ? { ...p, t: undefined } : p])) }));
      }
      return pose;
    },
  };
}
