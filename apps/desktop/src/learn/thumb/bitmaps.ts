// Small pictures of scenes (thumbnails, subject cards): each is drawn once per theme and size
// on one hidden canvas and kept as a bitmap, so a page with many of them has no live stage.
import { Stage, solidOf, THEMES, type Box, type Pose, type ThemeName, type View, type Viewport } from "@katabox/stage/canvas";
import { sceneFor } from "../poses/arrange";
import type { Scene } from "../poses/common";

export const THUMB_PAD: Viewport["pad"] = [8, 10, 8, 10];

/** A scene without its labels: they would be larger than the blocks they name. */
export function plain(scene: Scene): Scene {
  const { wide } = scene;
  return {
    shot: { ...scene.shot, text: null, room: [0, 0, 0, 0], clear: undefined },
    pose: (k): Pose => {
      const { pieces, edges, lines } = scene.pose(k);
      return { pieces, edges: edges?.map((e) => ({ ...e, t: undefined })), lines };
    },
    ...(wide ? { wide: () => plain(wide()) } : {}),
  };
}

/** The blocks of one step, with a little air. A scene keeps room for its whole run; a still
 * picture of a run that grows needs only what is there. */
function around(pose: Pose, theme: ThemeName): Box | null {
  const all = Object.entries(pose.pieces).filter(([, p]) => !p.ghost).map(([id, p]) => solidOf(id, p, THEMES[theme]));
  if (!all.length) return null;
  const least = (f: (s: (typeof all)[number]) => number) => Math.min(...all.map(f)), most = (f: (s: (typeof all)[number]) => number) => Math.max(...all.map(f));
  return [least((s) => s.x - s.w / 2) - 0.2, most((s) => s.x + s.w / 2) + 0.2, least((s) => s.y - s.d / 2) - 0.2, most((s) => s.y + s.d / 2) + 0.2, least((s) => s.z), most((s) => s.z + s.h)];
}

export type PictureOf = { /** Names the picture: equal keys are equal pictures. */ key: string; scene: () => Scene; index: number; view: View };

const KEEP = 80;
const drawn = new Map<string, HTMLCanvasElement>();
let sheet: HTMLCanvasElement | null = null;

function draw({ scene, index, view }: PictureOf, theme: ThemeName, w: number, h: number, scale: number): HTMLCanvasElement {
  sheet ??= document.createElement("canvas");
  // Never in the page, so it has no size of its own.
  for (const [name, value] of [["clientWidth", w], ["clientHeight", h]] as const) Object.defineProperty(sheet, name, { value, configurable: true });
  const s = new Stage(sheet, { theme, view, still: true, bare: true, pad: THUMB_PAD, scale });
  const shown = sceneFor(scene(), { w, h, pad: THUMB_PAD }, []);
  const pose = shown.pose(index), box = shown.shot.parts ? null : around(pose, theme);
  s.setShot(box ? { ...shown.shot, box } : shown.shot);
  s.show(pose, 0);
  const out = document.createElement("canvas");
  out.width = sheet.width;
  out.height = sheet.height;
  out.getContext("2d")?.drawImage(sheet, 0, 0);
  s.destroy();
  return out;
}

/** The numbers on the blocks need the app's font; it is loaded with the page. */
const fonts = () => (typeof document === "undefined" || !document.fonts ? null : document.fonts.load('700 40px "JetBrains Mono Variable"').catch(() => {}));

const queue: (() => void)[] = [];
let busy = false;
/** One picture at a time, with room for the page in between. */
function later(job: () => void) {
  queue.push(job);
  if (busy) return;
  busy = true;
  const next = () => {
    const run = queue.shift();
    if (!run) return void (busy = false);
    window.setTimeout(next, 0);
    run();
  };
  void Promise.resolve(fonts()).then(next);
}

/** Paints the picture on `target`, at once if it is known. Returns how to call it off. */
export function paint(target: HTMLCanvasElement, p: PictureOf, theme: ThemeName, w: number, h: number): () => void {
  const scale = Math.min(2, window.devicePixelRatio || 1), key = `${p.key}|${p.index}|${p.view}|${theme}|${w}x${h}@${scale}`;
  let on = true;
  const put = () => {
    if (!on) return;
    let bitmap = drawn.get(key);
    // The most recently used ones stay.
    if (bitmap) drawn.delete(key);
    else bitmap = draw(p, theme, w, h, scale);
    drawn.set(key, bitmap);
    if (drawn.size > KEEP) drawn.delete(drawn.keys().next().value!);
    target.width = bitmap.width;
    target.height = bitmap.height;
    target.getContext("2d")?.drawImage(bitmap, 0, 0);
    target.dataset.drawn = key;
  };
  if (drawn.has(key)) put();
  else later(put);
  return () => void (on = false);
}
