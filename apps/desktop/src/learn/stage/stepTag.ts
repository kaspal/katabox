// The step card's tag (stage, screen 3): one word for what the step does, read from the
// snapshot only (K-D6: tracers, steps and narration keys do not change). The narration
// still says everything; the tag is a quick visual cue next to it.
import type { Step } from "../engine/types";

export type StepTag = "start" | "compare" | "move" | "key" | "found" | "place" | "step" | "done";

export function stepTag(step: Step, index?: number, total?: number): StepTag {
  if (index === 0) return "start";
  const key = step.narration.key.toLowerCase();
  if (/found|match|hit/.test(key)) return "found";
  if (total !== undefined && index !== undefined && index === total - 1) return "done";
  const roles = Object.values(step.roles);
  if (roles.includes("swap")) return "move";
  if (roles.includes("compare")) return "compare";
  if (step.lifted !== null || roles.includes("key")) return "key";
  if (roles.includes("sorted")) return "place";
  return "step";
}
