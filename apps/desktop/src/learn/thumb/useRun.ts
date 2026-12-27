// A topic's run and scene for a picture: on the input that was watched, else on the topic's
// first case. Nothing is traced before `on`.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { wordsOf } from "../canvas/words";
import { caseInputs } from "../engine/cases";
import type { Step, TracerDef } from "../engine/types";
import { runTrace } from "../engine/useTrace";
import { sceneOf } from "../poses";
import type { Scene } from "../poses/common";
import { TRACERS } from "../tracers";
import { plain } from "./bitmaps";

export type Run = { key: string; def: TracerDef; steps: readonly Step[]; scene: Scene };

export function useRun(topic: string, input: readonly number[] | undefined, on: boolean, labels: boolean): Run | null {
  const { t } = useTranslation();
  const def = TRACERS[topic], own = input?.join();
  return useMemo(() => {
    if (!on || !def) return null;
    const trace = (values: readonly number[]) => {
      const r = runTrace(def, values);
      return "steps" in r ? { key: `${topic}:${values.join()}`, steps: r.steps } : null;
    };
    try {
      const r = (input && trace(input)) || trace(caseInputs(def)[0]!.input);
      if (!r) return null;
      const scene = sceneOf(def, r.steps, wordsOf(t, def));
      return { ...r, def, scene: labels ? scene : plain(scene) };
    } catch {
      return null;
    }
    // The input's contents, not its identity, decide the trace.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, def, own, t, labels]);
}
