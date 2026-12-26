// A scene on the canvas: one `Stage` for the life of the component, moved to the current
// step (after KataBox Mobile's StageView). Zoom and pan are in `zoom.ts`.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Stage, STILL, type Pose, type Rect, type ThemeName, type View } from "@katabox/stage/canvas";
import { sceneFor } from "../poses/arrange";
import type { Scene } from "../poses/common";
import { travel } from "../poses/travel";
import { scaleFor } from "./resolution";
import { bindZoom } from "./zoom";

export type CanvasSceneProps = {
  scene: Scene;
  index: number;
  theme: ThemeName;
  view: View;
  /** Reduced motion or motion off: every step is shown finished, at once. */
  still: boolean;
  /** The picture in words. */
  label: string;
  /** Moves keep pace with the player: 1 is normal. */
  pace?: number;
  /** The timeline is being dragged: go there almost at once. */
  quick?: boolean;
  /** Every step is a scene of its own (the debugger): the next one goes on from this one, and
   * the reader's zoom stays. */
  goesOn?: boolean;
  /** Show the next pose at once (a jump). */
  cut?: boolean;
  /** How things get from one pose to the next (`travel`). */
  way?: (from: Pose | null, to: Pose) => Pose;
  /** No floor: a small picture on a card. */
  bare?: boolean;
  /** What is in view changed: the "whole scene" button follows it. */
  onReach?: (r: Reach) => void;
};
/** `whole`: all of it is in view. `moved`: the reader zoomed or dragged. `fits`: all of it can
 * be in view with its text still readable. */
export type Reach = Stage["reach"];
export type Space = { pad: [number, number, number, number]; keepOut: Rect[] };
const QUICK_MS = 110;

/** Another monitor or display scale: the page size may stay the same, only the ratio changes. */
function watchRatio(change: () => void): () => void {
  if (typeof matchMedia === "undefined") return () => {};
  let mq: MediaQueryList;
  const on = () => {
    mq?.removeEventListener?.("change", on);
    mq = matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener?.("change", on);
    change();
  };
  on();
  return () => mq.removeEventListener?.("change", on);
}

export function CanvasScene({ scene, index, theme, view, still, label, pace = 1, quick = false, goesOn = false, cut = false, way = travel, bare = false, onReach, stage, pad, keepOut }: CanvasSceneProps & Space & { stage: RefObject<Stage | null> }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const tell = useRef(onReach);
  tell.current = onReach;
  const was = useRef<{ scene: Scene; pose: Pose } | null>(null);

  useLayoutEffect(() => {
    if (!cv.current?.getContext("2d")) return;
    const el = cv.current;
    const wanted = () => scaleFor(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    let scale = wanted();
    setSize(`${el.clientWidth}x${el.clientHeight}`);
    const s = new Stage(el, { theme, view, still, bare, pad, keepOut, scale, onReach: () => stage.current && tell.current?.(stage.current.reach) });
    stage.current = s;
    // For measuring frames and for screenshots from outside (`kbStage.costs`, `kbStage.busy`).
    // With several on screen, the last one made.
    Object.assign(window, { kbStage: s });
    // Another pane size or another screen may ask for another resolution.
    const rescale = () => {
      if (el.clientWidth) setSize(`${el.clientWidth}x${el.clientHeight}`);
      const next = wanted();
      if (next === scale) return;
      scale = next;
      s.configure({ scale });
    };
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(rescale);
    ro?.observe(el);
    window.addEventListener("resize", rescale);
    const unwatch = watchRatio(rescale);
    // No frames in the background or scrolled out of view; the move ends when it is back.
    let near = true;
    const seen = () => s.setShown(near && document.visibilityState !== "hidden");
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((es) => { near = es.at(-1)!.isIntersecting; seen(); });
    io?.observe(el);
    seen();
    document.addEventListener("visibilitychange", seen);
    const unzoom = bindZoom(el, s);
    return () => {
      unzoom();
      unwatch();
      io?.disconnect();
      document.removeEventListener("visibilitychange", seen);
      window.removeEventListener("resize", rescale);
      ro?.disconnect();
      s.destroy();
      stage.current = null;
      was.current = null;
    };
    // One stage for the life of the component; the effects below keep it up to date.
  }, []);
  useEffect(() => stage.current?.setTheme(theme), [theme]);
  useEffect(() => stage.current?.setView(view), [view]);
  useEffect(() => stage.current?.configure({ still }), [still]);
  const space = JSON.stringify([pad, keepOut]);
  useLayoutEffect(() => stage.current?.configure({ pad, keepOut }), [space]);
  // The arrangement for this pane; a new size may ask for the other one.
  const [size, setSize] = useState("");
  const base = useMemo(() => {
    const [w, h] = size.split("x").map(Number);
    return sceneFor(scene, { w: w ?? 0, h: h ?? 0, pad }, keepOut);
  }, [scene, size, space]);

  useLayoutEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.speed = pace;
    const pose = base.pose(index);
    const prev = was.current;
    if (prev?.scene !== base) {
      s.setShot(base.shot);
      if (prev && !goesOn) s.setUser(STILL);
    }
    // Another run of the same topic (new input) glides over; a new scene drops in.
    const from = prev && (prev.scene === base || prev.scene.shot.flat === base.shot.flat) ? prev.pose : null;
    was.current = { scene: base, pose };
    s.show(way(from, pose), cut && prev ? 0 : quick ? QUICK_MS : undefined);
  }, [base, index]);
  useEffect(() => {
    if (stage.current) stage.current.speed = pace;
  }, [pace]);

  return <canvas ref={cv} role="img" aria-label={label} tabIndex={-1} className="absolute inset-0 block size-full outline-none focus:shadow-[inset_0_0_0_2px_var(--ring)]" data-testid="canvas-scene" />;
}
