// Plays a guided lesson (ADR 0050): each step runs through its stretch once and stops on the
// last picture. A question holds the picture before the move until it is answered. It keeps
// its place while another tab is open, and only runs while `active`.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lesson } from "@/bindings";
import type { KeyAction } from "../engine/keys";
import type { Speed } from "../engine/usePlayer";
import { frameMs, type Stretch } from "./play";

/** Lessons keep a calm pace; the player's speed only matters a little here. */
const PACE: Record<Speed, number> = { 0.5: 0.7, 1: 1, 2: 1.4, 4: 1.9 };

export type LessonPlayer = {
  step: number;
  /** The run's step on screen. */
  frame: number;
  /** The picture's place in the stretch, from 0, and how many it has. */
  at: number;
  count: number;
  /** The option picked in this step's question, or null. */
  answer: number | null;
  /** A question is waiting. */
  asking: boolean;
  /** How long each picture stays while it plays, in ms. */
  every: number;
  playing: boolean;
  /** The last picture of the stretch is on screen. */
  ended: boolean;
  go: (step: number) => void;
  pick: (option: number) => void;
  /** The question is waiting and has this option. */
  canPick: (option: number) => boolean;
  /** The player keys: play or pause, one picture back or on, from the start. */
  act: (action: KeyAction) => void;
};

/** For a topic without a lesson: the hook still runs, and nothing shows it. */
export const NO_LESSON: Lesson = {
  minutes: 1,
  steps: [
    {
      id: "none",
      tag: "idea",
      title: "",
      body: "",
      tip: null,
      short: "",
      input: [],
      from: { keys: [], nth: 1, offset: 0 },
      to: { keys: [], nth: 1, offset: 0 },
      only: null,
      question: null,
    },
  ],
};
export const NO_STRETCHES: readonly Stretch[] = [{ run: { input: [], steps: [] }, frames: [0], before: 0 }];

type Options = {
  active: boolean;
  start: number;
  /** Reduced motion or motion off: open on the last picture, step by hand. */
  still: boolean;
  speed: Speed;
  onStep: (step: number) => void;
  /** The last step has played through. */
  onEnd: () => void;
};

export function useLesson(lesson: Lesson, stretches: readonly Stretch[], o: Options): LessonPlayer {
  const final = lesson.steps.length - 1;
  const [step, setStep] = useState(() => Math.min(o.start, final));
  const [answer, setAnswer] = useState<number | null>(null);
  const s = stretches[step]!;
  const last = s.frames.length - 1;
  const [at, setAt] = useState(o.still ? last : 0);
  const [playing, setPlaying] = useState(!o.still);
  const on = useRef(o);
  on.current = o;
  const asking = !!lesson.steps[step]!.question && answer === null;
  const ended = !asking && at >= last;
  const every = frameMs(last + 1) / PACE[o.speed];

  useEffect(() => {
    if (!o.active || !playing || asking) return;
    if (at >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setAt(at + 1), every);
    return () => clearTimeout(timer);
  }, [o.active, every, playing, asking, at, last]);

  useEffect(() => {
    if (o.active && step === final && ended) on.current.onEnd();
  }, [o.active, step, final, ended]);

  /** Show a stretch from its start, or its last picture when motion is reduced. */
  const show = useCallback((stretch: Stretch) => {
    const { still } = on.current;
    setAt(still ? stretch.frames.length - 1 : 0);
    setPlaying(!still);
  }, []);

  return {
    step,
    answer,
    asking,
    every,
    playing: playing && !asking && !ended,
    ended,
    at: asking ? 0 : at,
    count: last + 1,
    frame: asking ? s.before : s.frames[Math.min(at, last)]!,
    go: useCallback(
      (to: number) => {
        if (to < 0 || to > final) return;
        setStep(to);
        setAnswer(null);
        show(stretches[to]!);
        on.current.onStep(to);
      },
      [final, show, stretches],
    ),
    pick: useCallback(
      (option: number) => {
        setAnswer(option);
        show(s);
      },
      [s, show],
    ),
    canPick: (option) => asking && option < (lesson.steps[step]!.question?.options.length ?? 0),
    act: useCallback(
      (action: KeyAction) => {
        if (asking) return;
        if (action === "restart") {
          setAt(0);
          setPlaying(!on.current.still);
        } else if (action === "toggle") {
          if (at >= last) setAt(0);
          setPlaying(at >= last || !playing);
        } else {
          setPlaying(false);
          setAt(Math.min(last, Math.max(0, at + (action === "forward" ? 1 : -1))));
        }
      },
      [asking, at, last, playing],
    ),
  };
}
