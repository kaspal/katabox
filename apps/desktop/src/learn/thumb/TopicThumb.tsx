// A topic's live thumbnail (ADR 0042, K4): the topic's own scene on its first case input,
// drawn small. Rules (stage D8 and the K4 gate):
//  - nothing is traced or measured until the thumbnail is on screen (IntersectionObserver);
//  - it loops its steps only while `playing` and visible; off-screen it pauses;
//  - motion "off" or reduced motion: a still frame (`frame`, else the last step);
//  - the caller makes sure at most one thumbnail plays at a time (`useOneMover`).
// Lazy: the Learn engine stays out of the pages' first chunk.
import { useEffect, useMemo, useRef, useState } from "react";
import { SCENES } from "../scenes";
import { TRACERS } from "../tracers";
import { caseInputs } from "../engine/cases";
import { runTrace } from "../engine/useTrace";
import { useMotionOff, useReducedMotion } from "../engine/media";
import type { Step } from "../engine/types";

/** Scenes draw at this width, then scale into the thumbnail. */
const DRAW_W = 560;
/** Milliseconds per looped step. */
export const THUMB_STEP_MS = 650;

function useVisible<T extends Element>() {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver((e) => setVisible(e.some((x) => x.isIntersecting)), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, visible] as const;
}

function useWidthWhenVisible(el: HTMLElement | null, visible: boolean) {
  const [w, setW] = useState(0);
  useEffect(() => {
    if (!el || !visible) return;
    const measure = () => {
      const r = el.getBoundingClientRect().width;
      if (r > 0) setW(r);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, visible]);
  return w;
}

export default function TopicThumb({
  topic,
  playing = false,
  frame,
  height = 120,
  input,
}: {
  topic: string;
  /** Loop the steps (only one thumbnail in view should). */
  playing?: boolean;
  /** The step to show when still (a saved place); defaults to the last step. */
  frame?: number;
  height?: number;
  /** The input to trace (Continue: the one you watched); else the topic's first case input. */
  input?: number[];
}) {
  const [ref, visible] = useVisible<HTMLDivElement>();
  const width = useWidthWhenVisible(ref.current, visible);
  const off = useMotionOff();
  const reduce = useReducedMotion();
  const def = TRACERS[topic];
  // Traced once, when first visible (D8: no work for thumbnails never seen).
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (visible) setSeen(true);
  }, [visible]);
  const trace = useMemo<{ steps: Step[]; max: number } | null>(() => {
    if (!seen || !def) return null;
    const tryTrace = (values: readonly number[]) => {
      const r = runTrace(def, values);
      return "steps" in r ? { steps: r.steps, max: Math.max(1, ...values) } : null;
    };
    try {
      return (input && tryTrace(input)) || tryTrace(caseInputs(def)[0]!.input);
    } catch {
      return null;
    }
    // The input's contents, not its identity, decide the trace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, def, input?.join(",")]);
  const still = off || reduce;
  const n = trace?.steps.length ?? 0;
  const rest = Math.min(Math.max(0, frame ?? n - 1), Math.max(0, n - 1));
  const [k, setK] = useState(0);
  const loop = playing && visible && !still && n > 1;
  useEffect(() => {
    if (!loop) return;
    const id = window.setInterval(() => setK((x) => (x + 1) % n), THUMB_STEP_MS);
    return () => window.clearInterval(id);
  }, [loop, n]);
  const index = loop ? k : rest;
  const Scene = def ? SCENES[def.scene] : null;
  const scale = width > 0 ? width / DRAW_W : 0;
  return (
    <div
      ref={ref}
      className="relative overflow-hidden bg-panel2"
      style={{ height }}
      aria-hidden
      data-testid="topic-thumb"
      data-topic={topic}
      data-playing={loop || undefined}
      data-step={trace ? index : undefined}
      inert
    >
      {trace && Scene && scale > 0 && (
        <div className="pointer-events-none absolute left-0 top-1" style={{ width: DRAW_W, transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <Scene step={trace.steps[index]!} instant={!loop} def={def!} maxValue={trace.max} />
        </div>
      )}
    </div>
  );
}
