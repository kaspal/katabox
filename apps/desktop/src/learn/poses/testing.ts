// Shared by the pose and layout tests: a topic's runs (its own input and one of every
// preset) and its scene in a UI language.
import i18n, { initI18n } from "@/i18n";
import { topicFile } from "@/test/fakeLearn";
import { checkInput, presetIds, presetInput } from "../engine/inputs";
import { localize } from "../lesson/check";
import { lessonFile } from "../lesson/files";
import { runsOf as lessonRuns } from "../lesson/play";
import type { Step, TracerDef } from "../engine/types";
import { TRACERS } from "../tracers";
import { wordsOf } from "../canvas/words";
import { problemsOf, type Viewport } from "@katabox/stage/canvas";
import { sceneFor, sceneOf, type Scene } from ".";

initI18n("en");
export const LANGS = ["en", "es", "pt-BR"] as const;
export type Lang = (typeof LANGS)[number];
/** Every topic. */
export const POSED: readonly TracerDef[] = Object.values(TRACERS);

export function defaultInput(def: TracerDef): number[] {
  const line = /^default\s*=\s*(\[[\s\S]*?\])/m.exec(topicFile(def.subject, def.id, "topic.toml"))![1]!;
  return JSON.parse(line.replace(/,\s*\]/, "]")) as number[];
}
export function runsOf(def: TracerDef): { name: string; steps: Step[] }[] {
  const own = defaultInput(def);
  const out = [{ name: "default", steps: def.trace(own) }];
  for (const id of presetIds(def))
    for (let seed = 1; seed < 40; seed++) {
      const input = presetInput(def, id, seed, own.length);
      if (checkInput(def, input)) continue;
      out.push({ name: id, steps: def.trace(input) });
      break;
    }
  return out;
}
/** Every input its guided lesson shows. */
export function lessonRunsOf(def: TracerDef): { name: string; steps: readonly Step[] }[] {
  const lesson = localize(lessonFile(def.subject, def.id), "en");
  return [...new Set(lessonRuns(lesson, def))].map((r, k) => ({ name: `lesson run ${k + 1}`, steps: r.steps }));
}
export const sceneIn = (lang: Lang, def: TracerDef, steps: readonly Step[]): Scene => sceneOf(def, steps, wordsOf(i18n.getFixedT(lang), def));
/** What a reader could not see or read of a small scene in its box, over all its steps. */
export function layoutFaults(scene: Scene, steps: number, view: Viewport, views: readonly ("iso" | "2d")[] = ["iso"]): string[] {
  const shown = sceneFor(scene, view, []);
  return Array.from({ length: steps }, (_, k) => views.flatMap((v) => problemsOf(shown.pose(k), shown.shot, view, v, []).map((what) => `${what} | ${v} step ${k}`))).flat();
}
