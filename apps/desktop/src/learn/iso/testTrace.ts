// Test helper: a topic's trace on its cases' first input (what kb-pack checks), with the
// largest value for bar heights.
import { caseInputs } from "../engine/cases";
import type { Step, TracerDef } from "../engine/types";

export function defaultTrace(def: TracerDef): { steps: Step[]; maxValue: number } {
  const input = caseInputs(def)[0]!.input;
  return { steps: def.trace(input), maxValue: Math.max(1, ...input) };
}
