// Which arrangement of a scene a stage of this size shows. Also used by the debugger's
// drawings, which do not need the topics' builders.
import { boxesOf, fit, MIN_PX, padsFor, type Piece, type Pose, type Rect, type Shot, type Viewport } from "@katabox/stage/canvas";
import type { Scene } from "./common";

/** The arrangement of a scene for a stage of this size: the wide one where it shows clearly
 * larger. Judged over both views, so switching the view never moves things about. */
export function sceneFor(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  return readable(lifted(arranged(scene, view, keepOut), view, keepOut), view, keepOut);
}

/** The names of rows stand left of a scene and its own name may stand under it, in the room
 * the scene asks for (`shot.room`). The stage keeps the solids clear of the counters at the
 * bottom left; this lifts the scene a little more where those names would lie under them. */
const LIFT = 6, MOST_LIFT = 72;
function lifted(scene: Scene, view: Viewport, keepOut: readonly Rect[]): Scene {
  const { shot } = scene, low = keepOut.filter((k) => k.y + k.h / 2 > view.h / 2);
  if (!view.w || low.length === 0) return scene;
  // Only where the scene stands square to the reader is its room a rectangle.
  const views = [0, 1].filter((v) => v === 1 || (!shot.only2d && shot.yaw === 0));
  const at = (s: Shot, v: number) => fit(s, boxesOf(s), undefined, { ...view, pad: padsFor(s, view, keepOut, v) }, v);
  const covered = (s: Shot) =>
    views.some((v) => {
      const cam = at(s, v);
      return boxesOf(s).some((b) => {
        const xs: number[] = [], ys: number[] = [];
        for (let q = 0; q < 8; q++) {
          const [x, y] = cam.project(b[q & 1]!, b[2 + ((q >> 1) & 1)]!, b[4 + ((q >> 2) & 1)]!);
          xs.push(x);
          ys.push(y);
        }
        const x0 = Math.min(...xs) - shot.room[3], x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys) + shot.room[2];
        return low.some((k) => Math.min(x1, k.x + k.w) - Math.max(x0, k.x) > 1 && Math.min(y1, k.y + k.h) - Math.max(y0, k.y) > 1);
      });
    });
  const whole = (s: Shot) => views.every((v) => at(s, v).whole);
  if (!covered(shot) || !whole(shot)) return scene;
  for (let up = LIFT; up <= MOST_LIFT; up += LIFT) {
    const next: Shot = { ...shot, room: [shot.room[0], shot.room[1], shot.room[2] + up, shot.room[3]] };
    if (!whole(next)) break;
    if (!covered(next)) return { ...scene, shot: next };
  }
  return scene;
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
