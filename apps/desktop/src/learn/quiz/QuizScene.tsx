// The scene of a quiz question (ADR 0049): the moment it asks about, and once it is answered
// right, the next step, so the reader sees what really happens. A wrong answer moves nothing,
// because the question can be tried again. A question about no moment shows the first picture.
// Made when it first comes into view.
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { sceneSummary } from "../canvas/describe";
import { StageBox } from "../canvas/StageBox";
import { useCanvasTheme } from "../canvas/useCanvasTheme";
import type { TopicView } from "../canvas/useTopicView";
import { wordsOf } from "../canvas/words";
import { useReducedMotion } from "../engine/media";
import type { Step, TracerDef } from "../engine/types";
import { sceneOf } from "../poses";
import { useSeen } from "../thumb/useSeen";

/** A moment to look at the answer before the scene moves. */
export const ANSWER_MS = 350;

export function QuizScene({ def, steps, step, answered, view }: { def: TracerDef; steps: readonly Step[]; step: number | null; answered: boolean; view: TopicView }) {
  const { t } = useTranslation();
  const theme = useCanvasTheme(), still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null), seen = useSeen(box);
  const at = Math.min(step ?? 0, steps.length - 1), next = step === null ? at : Math.min(at + 1, steps.length - 1);
  const [moved, setMoved] = useState(false);
  useEffect(() => {
    if (!answered) return setMoved(false);
    const timer = window.setTimeout(() => setMoved(true), still ? 0 : ANSWER_MS);
    return () => window.clearTimeout(timer);
  }, [answered, still]);
  const scene = useMemo(() => (seen ? sceneOf(def, steps, wordsOf(t, def)) : null), [seen, def, steps, t]);
  const index = moved ? next : at;
  return (
    <div ref={box} className="h-52 overflow-hidden rounded-xl border-[1.5px] border-border" data-testid="quiz-frame" data-step={index}>
      {scene && <StageBox small className="size-full" scene={scene} index={index} theme={theme} view={scene.shot.only2d ? "2d" : view} still={still} label={sceneSummary(t, steps[index]!)} />}
    </div>
  );
}
