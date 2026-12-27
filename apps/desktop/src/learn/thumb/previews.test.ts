import { expect, test } from "vitest";
import { planOf, problemsOf } from "@katabox/stage/canvas";
import { sceneFor } from "../poses";
import { LANGS, POSED, defaultInput, sceneIn } from "../poses/testing";
import { beside } from "./beside";
import { bare, padFor, withoutNames } from "./ShowcaseScene";

/** The previews of All topics, of the chooser and of the lesson's list, as measured. */
const BOXES = [[438, 330], [394, 270], [300, 200], [560, 330]] as const;
test("the last picture of every topic can be read in a preview, in three languages", () => {
  const bad: string[] = [];
  for (const def of POSED) for (const lang of LANGS) {
    const steps = def.trace(defaultInput(def)), full = sceneIn(lang, def, steps);
    for (const [w, h] of BOXES) {
      const small = bare(w, h), scene = small ? withoutNames(full) : full;
      const view = { w, h, pad: padFor(def.scene === "growth" && !small, 0) }, shown = sceneFor(scene, view, []);
      const v = shown.shot.only2d || def.scene === "growth" ? "2d" : "iso";
      for (const what of problemsOf(shown.pose(steps.length - 1), shown.shot, view, v)) bad.push(`${def.id} ${lang} ${w}x${h}: ${what}`);
    }
  }
  expect(bad).toEqual([]);
});

/** The large pictures of Learn, Home and Practice, as measured: width, height, how far the words reach. */
const LARGE = [[998, 481, 462], [670, 480, 308], [1230, 560, 462], [617, 520, 270]] as const;
test("no label of a large picture lies on the words beside it", () => {
  const bad: string[] = [];
  let left = 0, all = 0;
  for (const def of POSED) {
    if (def.scene === "growth") continue;
    const steps = def.trace(defaultInput(def)), full = sceneIn("en", def, steps);
    for (const [w, h, side] of LARGE) {
      const it = beside(bare(w, h) ? withoutNames(full) : full, steps.length, { w, h }, padFor(false, side), side, "iso"), view = { w, h, pad: it.pad }, s = sceneFor(it.scene, view, []);
      const before = { w, h, pad: padFor(false, side) }, b = sceneFor(bare(w, h) ? withoutNames(full) : full, before, []), end = steps.length - 1;
      if (planOf(b.pose(end), b.shot, before, []).cams.iso.whole && !planOf(s.pose(end), s.shot, view, []).cams.iso.whole) bad.push(`${def.id} ${w}: no longer whole`);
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
