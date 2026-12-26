// Turns a guided lesson (ADR 0050) into stretches of real tracer runs. Pure: no React, no
// drawing. Anchors name steps by their narration key, so they survive changes that plain
// step numbers would not.
import type { Lesson, LessonAnchor, LessonStep } from "@/bindings";
import type { Step, TracerDef } from "../engine/types";

/** A step's narration key without its topic ("quick-sort.place" → "place"). */
const nameOf = (s: Step) => s.narration.key.slice(s.narration.key.indexOf(".") + 1);

/** The step an anchor names, or null when the run has no such step. */
export function resolve(anchor: LessonAnchor, steps: readonly Step[]): number | null {
  const hits = steps.flatMap((s, k) => (anchor.keys.includes(nameOf(s)) ? [k] : []));
  const at = anchor.nth > 0 ? hits[anchor.nth - 1] : hits[hits.length + anchor.nth];
  if (at === undefined) return null;
  const k = at + anchor.offset;
  return k >= 0 && k < steps.length ? k : null;
}

export type Run = { input: readonly number[]; steps: readonly Step[] };

/** One lesson step, ready to play. */
export type Stretch = {
  /** The whole run it belongs to; steps with the same input share one. */
  run: Run;
  /** The run's steps to show, in order. */
  frames: number[];
  /** What a question shows before it is answered: the step just before the stretch. */
  before: number;
};

export function runsOf(lesson: Pick<Lesson, "steps">, def: Pick<TracerDef, "trace">): Run[] {
  const made = new Map<string, Run>();
  return lesson.steps.map(({ input }) => {
    const key = input.join();
    let run = made.get(key);
    if (!run) made.set(key, (run = { input, steps: def.trace(input) }));
    return run;
  });
}

/** The steps a lesson step plays, or null when an anchor names nothing. */
export function framesOf(step: Pick<LessonStep, "from" | "to" | "only">, run: Run): number[] | null {
  const from = resolve(step.from, run.steps);
  const to = resolve(step.to, run.steps);
  if (from === null || to === null || from > to) return null;
  const all = Array.from({ length: to - from + 1 }, (_, k) => from + k);
  return step.only ? all.filter((k) => step.only!.includes(nameOf(run.steps[k]!))) : all;
}

/** Every step's stretch, or null when one names nothing to play (the lesson suite checks the
 * bundled lessons; the app then shows the topic without its lesson). */
export function stretchesOf(lesson: Pick<Lesson, "steps">, def: Pick<TracerDef, "trace">): Stretch[] | null {
  const runs = runsOf(lesson, def);
  const out: Stretch[] = [];
  for (const [k, s] of lesson.steps.entries()) {
    const run = runs[k]!;
    const frames = framesOf(s, run);
    if (!frames?.length) return null;
    out.push({ run, frames, before: s.question ? Math.max(0, frames[0]! - 1) : frames[0]! });
  }
  return out;
}

/** How long each picture of a stretch stays, in ms: long stretches go faster, up to a point. */
export const frameMs = (frames: number) => (frames <= 6 ? 1300 : frames <= 14 ? 1000 : frames <= 26 ? 760 : 600);
