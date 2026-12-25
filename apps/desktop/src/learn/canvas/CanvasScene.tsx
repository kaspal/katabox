// A scene on the canvas: one `Stage` for the life of the component, moved to the current
// step (after KataBox Mobile's StageView, without its gestures).
import { useEffect, useLayoutEffect, useRef } from "react";
import { Stage, type Pose, type Rect, type ThemeName, type View } from "@katabox/stage/canvas";
import type { Scene } from "../poses";
import { travel } from "../poses/travel";
import { scaleFor } from "./resolution";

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
};
export type Space = { pad: [number, number, number, number]; keepOut: Rect[] };
const QUICK_MS = 110;

export function CanvasScene({ scene, index, theme, view, still, label, pace = 1, quick = false, pad, keepOut }: CanvasSceneProps & Space) {
  const cv = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const was = useRef<{ scene: Scene; pose: Pose } | null>(null);

  useLayoutEffect(() => {
    if (!cv.current?.getContext("2d")) return;
    const el = cv.current;
    const wanted = () => scaleFor(el.clientWidth, el.clientHeight, window.devicePixelRatio || 1);
    let scale = wanted();
    const s = new Stage(el, { theme, view, still, pad, keepOut, scale });
    stage.current = s;
    // For measuring frames and for screenshots from outside (`kbStage.costs`, `kbStage.busy`).
    // The whole chunk is only in development builds and KataBox Preview.
    Object.assign(window, { kbStage: s });
    // Another pane size or another screen may ask for another resolution.
    const rescale = () => {
      const next = wanted();
      if (next === scale) return;
      scale = next;
      s.configure({ scale } as Parameters<Stage["configure"]>[0]);
      s.resize();
    };
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(rescale);
    ro?.observe(el);
    window.addEventListener("resize", rescale);
    const seen = () => s.setShown(document.visibilityState !== "hidden");
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => {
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

  useLayoutEffect(() => {
    const s = stage.current;
    if (!s) return;
    s.speed = pace;
    const pose = scene.pose(index);
    const prev = was.current;
    if (prev?.scene !== scene) s.setShot(scene.shot);
    // Another run of the same topic (new input) glides over; a new scene drops in.
    const from = prev && (prev.scene === scene || prev.scene.shot.flat === scene.shot.flat) ? prev.pose : null;
    was.current = { scene, pose };
    s.show(travel(from, pose), quick ? QUICK_MS : undefined);
  }, [scene, index]);
  useEffect(() => {
    if (stage.current) stage.current.speed = pace;
  }, [pace]);

  return <canvas ref={cv} role="img" aria-label={label} className="absolute inset-0 block size-full" data-testid="canvas-scene" />;
}
