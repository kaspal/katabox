import { expect, test } from "vitest";
import { planOf, problemsOf } from "@katabox/stage/canvas";
import { caseInputs } from "../engine/cases";
import { sceneFor } from "../poses";
import { LANGS, POSED, defaultInput, sceneIn } from "../poses/testing";
import { beside } from "./beside";
import { opening } from "./opening";
import { bare, padFor, withoutNames } from "./ShowcaseScene";

/** The previews of All topics, of the chooser and of the lesson's list, as measured. */
const BOXES = [[438, 330], [394, 270], [300, 200], [560, 330]] as const;
test("the last picture of every topic can be read in a preview, in three languages", () => {
  const bad: string[] = [];
  for (const def of POSED) for (const lang of LANGS) {
    const steps = def.trace(defaultInput(def)), full = sceneIn(lang, def, steps);
    for (const [w, h] of BOXES) {
      const small = bare(w, h), scene = small ? withoutNames(full) : full;
      const view = { w, h, pad: padFor(def.scene === "growth" && !small, 0, w) }, shown = sceneFor(scene, view, []);
      const v = shown.shot.only2d || def.scene === "growth" ? "2d" : "iso";
      for (const what of problemsOf(shown.pose(steps.length - 1), shown.shot, view, v)) bad.push(`${def.id} ${lang} ${w}x${h}: ${what}`);
    }
  }
  expect(bad).toEqual([]);
});

/** The large pictures of Learn, Home and Practice, as measured: width, height, how far the words reach. */
const LARGE = [[998, 481, 462], [670, 480, 308], [1230, 560, 462], [617, 520, 270], [752, 378, 345]] as const;
test("a large picture is whole and no label lies on the words beside it", () => {
  const bad: string[] = [];
  let left = 0, all = 0;
  for (const def of POSED) {
    if (def.scene === "growth") continue;
    // The run the picture shows (`useRun`).
    const steps = def.trace(caseInputs(def)[0]!.input), full = sceneIn("en", def, steps);
    for (const [w, h, side] of LARGE) {
      const it = beside(bare(w, h) ? withoutNames(full) : full, steps.length, { w, h }, padFor(false, side, w), side, "iso"), view = { w, h, pad: it.pad }, s = sceneFor(it.scene, view, []);
      if (!planOf(s.pose(steps.length - 1), s.shot, view, []).cams.iso.whole) bad.push(`${def.id} ${w}: not whole`);
      for (let k = 0; k < steps.length; k += Math.ceil(steps.length / 12)) {
        const plan = planOf(s.pose(k), s.shot, view, []);
        all++;
        for (const l of plan.iso.labels.values()) if (!l.hidden && l.anchor[0] + l.off[0] - l.w / 2 < side) bad.push(`${def.id} ${w} step ${k}: ${l.text}`);
        const was = sceneFor(full, view, []).pose(k);
        if (was.call && !s.pose(k).call) left++;
      }
    }
  }
  expect(bad).toEqual([]);
  // Leaving a label out is the exception.
  expect(left / all).toBeLessThan(0.05);
}, 60_000);

test("a large picture opens and rests on a step that shows something", () => {
  const solid = (pose: { pieces: Record<string, { ghost?: boolean }> }) => Object.values(pose.pieces).filter((p) => !p.ghost).length;
  const bad: string[] = [];
  for (const def of POSED) {
    const steps = def.trace(caseInputs(def)[0]!.input), scene = sceneIn("en", def, steps), end = steps.length - 1;
    const from = opening(scene, steps, end), first = solid(scene.pose(from)), last = solid(scene.pose(end));
    if (!last || first * 3 < last) bad.push(`${def.id}: opens on step ${from} with ${first} of ${last}`);
    // A saved place before that is still where the picture ends.
    if (opening(scene, steps, 1) > 1) bad.push(`${def.id}: opens after a saved first step`);
  }
  expect(bad).toEqual([]);
  // The first picture a new user sees: all six shapes stand from the start.
  const growth = POSED.find((d) => d.id === "big-o-growth")!, steps = growth.trace(caseInputs(growth)[0]!.input);
  expect(steps[opening(sceneIn("en", growth, steps), steps, steps.length - 1)]!.chart!.shown).toBe(6);
});
