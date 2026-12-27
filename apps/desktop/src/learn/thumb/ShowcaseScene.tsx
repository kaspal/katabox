// The moving part of a large picture (`ShowcaseFrame`): the run, its timing and the room the
// scene has beside what lies on it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Rect, Stage } from "@katabox/stage/canvas";
import { CanvasScene, type Space } from "../canvas/CanvasScene";
import type { Scene } from "../poses/common";
import { lessonPace } from "../canvas/pace";
import { measureKeepOut } from "../canvas/StageBox";
import { useCanvasTheme } from "../canvas/useCanvasTheme";
import { useTopicView } from "../canvas/useTopicView";
import { useReducedMotion } from "../engine/media";
import { beside } from "./beside";
import { opening } from "./opening";
import { useRun } from "./useRun";
import type { SceneProps } from "./ShowcaseFrame";
import { useSeen, useVisible } from "./useSeen";

const PAD: Space["pad"] = [22, 26, 22, 26];
/** Labels stand out of the scene a little; the words beside it stay clear of them. */
const AIR = 28;
/** The times of the growth picture stand right of its bars, past the scene. */
const TIMES = 130;
const GROWTH_ROOM = 560;
/** Where the words leave less than this, less air is kept around the scene. */
const TIGHT = 480;
/** Room around the scene; `side`: how far the words at the left reach, `w`: the picture's width. */
export const padFor = (growth: boolean, side: number, w: number): Space["pad"] =>
  growth ? [PAD[0], TIMES, PAD[2], side ? side + AIR : PAD[3]] : side > 0 && w - side < TIGHT ? [16, 14, 16, side + 14] : [PAD[0], PAD[1], PAD[2], side ? side + AIR : PAD[3]];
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

export default function ShowcaseScene({ box, again, onShow, topic, input, frame, hold = false }: SceneProps) {
  const stage = useRef<Stage | null>(null);
  const seen = useSeen(box), visible = useVisible(box), still = useReducedMotion();
  const theme = useCanvasTheme(), [view] = useTopicView(topic);
  const run = useRun(topic, input, seen, true);
  const n = run?.steps.length ?? 0;
  const end = frame !== undefined && frame > 0 ? Math.min(frame, n - 1) : n - 1;
  const from = useMemo(() => (run ? opening(run.scene, run.steps, end) : 0), [run, end]);
  /** Steps played since the opening one. */
  const [k, setK] = useState(0), left = end - from;
  const every = Math.min(MOST_MS, Math.max(LEAST_MS, RUN_MS / (left + 1)));
  const key = run?.key;
  useEffect(() => setK(0), [key]);
  const playing = !still && !hold && visible && k < left;
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => setK((x) => x + 1), every);
    return () => window.clearTimeout(timer);
  }, [playing, k, every, key]);
  const last = useRef(left);
  last.current = left;
  useEffect(() => {
    if (again > 0) setK((x) => (x >= last.current ? 0 : x));
  }, [again]);

  const [keepOut, setKeepOut] = useState<Rect[]>([]);
  const [side, setSide] = useState(0), [small, setSmall] = useState(false), [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => {
      const next = measureKeepOut(el), left = el.querySelector<HTMLElement>("[data-side]");
      setSmall(el.clientWidth > 0 && bare(el.clientWidth, el.clientHeight));
      const words = left ? Math.ceil(left.getBoundingClientRect().right - el.getBoundingClientRect().left) : 0;
      setSide(words);
      setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
      setKeepOut((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.querySelectorAll("[data-keep], [data-side]").forEach((x) => ro.observe(x));
    return () => ro.disconnect();
  }, [box]);

  const room = size.w - side, growth = run?.def.scene === "growth";
  // The growth picture's names need more room than others: beside words they would touch.
  const alone = small || (growth && room > 0 && room < GROWTH_ROOM);
  const flat = run?.scene.shot.only2d || growth;
  const shown = useMemo(() => {
    if (!run) return null;
    const scene = alone ? withoutNames(run.scene) : run.scene, pad = padFor(growth && !alone, side, size.w);
    return growth ? { scene, pad } : beside(scene, run.steps.length, size, pad, side, flat ? "2d" : view);
  }, [run, alone, growth, side, size, flat, view]);
  const index = still ? end : from + Math.min(k, left), moves = !!run && playing;
  useLayoutEffect(() => onShow(run ? { step: index, playing: moves } : null), [onShow, run, index, moves]);
  return shown && <CanvasScene key={topic} stage={stage} scene={shown.scene} index={Math.max(0, index)} theme={theme} view={flat ? "2d" : view} still={still} label="" pace={lessonPace(every)} pad={shown.pad} keepOut={keepOut} />;
}
