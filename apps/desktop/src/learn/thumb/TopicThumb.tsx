// A topic's thumbnail (ADR 0042, 0049): the topic's own scene on its first case input, small
// and without labels. Rules:
//  - nothing is traced or drawn until the thumbnail is on screen;
//  - it loops its steps only while `playing` and visible; otherwise it is a bitmap;
//  - motion "off" or reduced motion: a still picture (`frame`, else the last step);
//  - the caller makes sure that at most one thumbnail plays at a time.
// Lazy: the Learn engine stays out of the pages' first chunk.
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { lessonPace } from "../canvas/pace";
import { wordsOf } from "../canvas/words";
import { caseInputs } from "../engine/cases";
import { useReducedMotion } from "../engine/media";
import { runTrace } from "../engine/useTrace";
import { sceneOf } from "../poses";
import { TRACERS } from "../tracers";
import { Picture } from "./Picture";
import { plain } from "./bitmaps";
import { useSeen, useVisible } from "./useSeen";

/** Milliseconds per looped step. */
export const THUMB_STEP_MS = 650;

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
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const visible = useVisible(box), seen = useSeen(box), still = useReducedMotion();
  const def = TRACERS[topic], own = input?.join();
  const run = useMemo(() => {
    if (!seen || !def) return null;
    const tryTrace = (values: readonly number[]) => {
      const r = runTrace(def, values);
      return "steps" in r ? { key: `${topic}:${values.join()}`, steps: r.steps } : null;
    };
    try {
      const r = (input && tryTrace(input)) || tryTrace(caseInputs(def)[0]!.input);
      return r && { ...r, scene: plain(sceneOf(def, r.steps, wordsOf(t, def))) };
    } catch {
      return null;
    }
    // The input's contents, not its identity, decide the trace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, def, own, t]);
  const n = run?.steps.length ?? 0;
  const rest = Math.min(Math.max(0, frame ?? n - 1), Math.max(0, n - 1));
  const [k, setK] = useState(0);
  const loop = playing && visible && !still && n > 1;
  useEffect(() => {
    if (!loop) return;
    const id = window.setInterval(() => setK((x) => (x + 1) % n), THUMB_STEP_MS);
    return () => window.clearInterval(id);
  }, [loop, n]);
  // Big-O's six shapes stand in a wide row: from the corner they would be specks.
  const view = run?.scene.shot.only2d || def?.scene === "growth" ? "2d" : "iso";
  const index = loop ? Math.min(k, n - 1) : rest;
  return (
    <div ref={box} className="overflow-hidden bg-panel2" style={{ height }} aria-hidden data-testid="topic-thumb" data-topic={topic} data-playing={loop || undefined} data-step={run ? index : undefined}>
      <Picture
        className="size-full"
        of={run && { key: run.key, scene: () => run.scene, index: rest, view }}
        moving={loop && run ? { scene: run.scene, index, pace: lessonPace(THUMB_STEP_MS) } : null}
      />
    </div>
  );
}
