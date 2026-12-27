import { expect, test } from "vitest";
import { problemsOf } from "@katabox/stage/canvas";
import { sceneFor } from "../poses";
import { LANGS, POSED, defaultInput, sceneIn } from "../poses/testing";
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
