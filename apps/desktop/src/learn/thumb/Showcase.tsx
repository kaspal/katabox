// The large picture of a topic (ADR 0052): its real scene, with its labels, on the floor. It
// plays once when it appears or another topic is chosen, and rests on its last picture (or
// on the saved step); under the pointer or on focus it plays again. Reduced motion shows the
// last picture. What lies on it carries `data-keep`, and what fills its left side
// `data-side`: the scene keeps clear of both.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Rect, Stage } from "@katabox/stage/canvas";
import { cn } from "@/lib/utils";
import { CanvasScene, type Space } from "../canvas/CanvasScene";
import type { Scene } from "../poses/common";
import { lessonPace } from "../canvas/pace";
import { measureKeepOut } from "../canvas/StageBox";
import { useCanvasTheme } from "../canvas/useCanvasTheme";
import { useTopicView } from "../canvas/useTopicView";
import { useReducedMotion } from "../engine/media";
import { useRun } from "./useRun";
import { useSeen, useVisible } from "./useSeen";

const PAD: Space["pad"] = [22, 26, 22, 26];
/** Labels stand out of the scene a little; the words beside it stay clear of them. */
const AIR = 28;
/** The times of the growth picture stand right of its bars, past the scene. */
const TIMES = 130;
/** Room around the scene; `side`: how far the words at the left reach. */
export const padFor = (growth: boolean, side: number): Space["pad"] => [PAD[0], growth ? TIMES : PAD[1], PAD[2], side ? side + AIR : PAD[3]];
/** Below this size names would lie over each other: the picture shows the values alone. */
export const bare = (w: number, h: number) => w < 430 || h < 290;
export const withoutNames = (scene: Scene): Scene => {
  const poses = new Map<number, ReturnType<Scene["pose"]>>();
  return {
    ...scene,
    ...(scene.wide && { wide: () => { const w = scene.wide!(); return w && withoutNames(w); } }),
    pose: (k) => {
      if (!poses.has(k)) poses.set(k, { ...scene.pose(k), tags: undefined });
      return poses.get(k)!;
    },
  };
};
/** The whole run in about this long, however many steps it has. */
const RUN_MS = 14_000, LEAST_MS = 260, MOST_MS = 750;

export default function Showcase({
  topic,
  input,
  frame,
  hold = false,
  className,
  children,
}: {
  topic: string;
  /** The input that was watched; else the topic's first case. */
  input?: number[];
  /** The saved step: the picture ends there. */
  frame?: number;
  /** Another picture moves now: at most one does. */
  hold?: boolean;
  className?: string;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null);
  const seen = useSeen(box), visible = useVisible(box), still = useReducedMotion();
  const theme = useCanvasTheme(), [view] = useTopicView(topic);
  const run = useRun(topic, input, seen, true);
  const n = run?.steps.length ?? 0;
  const end = frame !== undefined && frame > 0 ? Math.min(frame, n - 1) : n - 1;
  const [k, setK] = useState(0);
  const every = Math.min(MOST_MS, Math.max(LEAST_MS, RUN_MS / (end + 1)));
  const key = run?.key;
  useEffect(() => setK(0), [key]);
  const playing = !still && !hold && visible && k < end;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setK((x) => x + 1), every);
    return () => window.clearTimeout(timer);
  }, [playing, k, every, key]);
  const again = () => setK((x) => (x >= end ? 0 : x));

  const [keepOut, setKeepOut] = useState<Rect[]>([]);
  const [side, setSide] = useState(0), [small, setSmall] = useState(false);
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => {
      const next = measureKeepOut(el), left = el.querySelector<HTMLElement>("[data-side]");
      setSmall(el.clientWidth > 0 && bare(el.clientWidth, el.clientHeight));
      setSide(left ? Math.ceil(left.getBoundingClientRect().right - el.getBoundingClientRect().left) : 0);
      setKeepOut((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.querySelectorAll("[data-keep], [data-side]").forEach((x) => ro.observe(x));
    return () => ro.disconnect();
  }, []);

  const scene = useMemo(() => run && (small ? withoutNames(run.scene) : run.scene), [run, small]);
  const growth = run?.def.scene === "growth", flat = run?.scene.shot.only2d || growth;
  const index = still ? end : Math.min(k, end);
  return (
    <div ref={box} onPointerEnter={again} onFocus={again} className={cn("relative overflow-hidden", className)} data-testid="showcase" data-topic={topic} data-step={run ? index : undefined} data-playing={(run && playing) || undefined}>
      {/* A picture, not a stage to work with: no zoom, no keys; the words beside it say it. */}
      <div aria-hidden inert className="pointer-events-none absolute inset-0">
        {run && <CanvasScene key={topic} stage={stage} scene={scene!} index={Math.max(0, index)} theme={theme} view={flat ? "2d" : view} still={still} label="" pace={lessonPace(every)} pad={padFor(growth && !small, side)} keepOut={keepOut} />}
      </div>
      {children}
    </div>
  );
}
