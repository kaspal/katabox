// The layout check (ADR 0049): every step of every run, in both views and three languages,
// on the stage sizes measured in the app (`spaces.json`: window size → stage size, the
// padding the bars along its edges take, and the rectangles of the controls that lie on it). Split over `layout-<n>.test.ts` to run in
// parallel. The whole matrix takes minutes, so `pnpm test` checks each topic's own input on
// two sizes and its lesson on the smallest; `KB_LAYOUT_FULL=1` adds every preset and every
// size. `KB_LAYOUT_TOPICS=a,b` checks only those.
import { expect, test } from "vitest";
import { problemsOf, ZOOMED, type Rect, type Viewport } from "@katabox/stage/canvas";
import spaces from "./spaces.json";
import { sceneFor } from ".";
import { LANGS, POSED, lessonRunsOf, runsOf, sceneIn, type Lang } from "./testing";

type Space = { w: number; h: number; pad: Viewport["pad"]; keepOut: Rect[] };
const SPACES = spaces as unknown as Record<string, Record<Lang, Record<string, Space>>>;

const FULL = process.env.KB_LAYOUT_FULL === "1";
const QUICK = ["1280x720", "1920x1080", "1280x720 lesson"];
const ONLY = process.env.KB_LAYOUT_TOPICS?.split(",");
const TOPICS = POSED.filter((d) => !ONLY || ONLY.includes(d.id));

/** Topics whose scene can be larger than the stage on a small pane, because its text would
 * get too small: a value may then lie under a control until the reader drags the scene or
 * asks for the whole of it. Anywhere else this is a fault. */
export const LARGE: Record<string, string> = {};

export type Found = { what: string; where: string };

/** What a reader could not see or read, as `problemsOf` reports it. `zoomed` holds what is
 * covered only because the scene is larger than the stage. */
export function layoutProblems(id: string): { checked: number; found: Found[]; zoomed: Found[] } {
  const def = POSED.find((d) => d.id === id)!;
  const found: Found[] = [], zoomed: Found[] = [];
  let checked = 0;
  const own = runsOf(def).slice(0, FULL ? undefined : 1).map((r) => ({ ...r, lesson: false }));
  for (const { name, steps, lesson } of [...own, ...lessonRunsOf(def).map((r) => ({ ...r, lesson: true }))]) {
    // A picture whose labels read the same in another language is the same picture.
    const seen = new Set<string>();
    for (const lang of LANGS) {
      const scene = sceneIn(lang, def, steps);
      for (const [size, s] of Object.entries(SPACES[id]![lang])) {
        if (size.endsWith("lesson") !== lesson || (!FULL && !QUICK.includes(size))) continue;
        const view: Viewport = { w: s.w, h: s.h, pad: s.pad }, shown = sceneFor(scene, view, s.keepOut);
        const place = `${s.w},${s.h},${s.pad},${JSON.stringify(s.keepOut)}`;
        steps.forEach((_, k) => {
          const pose = shown.pose(k), key = JSON.stringify(pose) + place;
          if (seen.has(key)) return;
          seen.add(key);
          for (const v of shown.shot.only2d ? (["2d"] as const) : (["iso", "2d"] as const)) {
            checked++;
            for (const what of problemsOf(pose, shown.shot, view, v, s.keepOut))
              (what.endsWith(ZOOMED) ? zoomed : found).push({ what, where: `${name} ${lang} ${size} ${v} step ${k}` });
          }
        });
      }
    }
  }
  return { checked, found, zoomed };
}

const SHARDS = 16;
export function checkShard(n: number) {
  const topics = TOPICS.filter((_, k) => k % SHARDS === n).map((d) => d.id);
  if (topics.length === 0) return test("nothing asked of this part", () => {});
  test.each(topics)("%s: nothing cut, covered or too small", (id) => {
    const { checked, found, zoomed } = layoutProblems(id);
    if (FULL && (found.length || zoomed.length)) console.log(`LAYOUT ${id}: ${checked} pictures, ${found.length} faults, ${zoomed.length} under a control while larger than the stage\n${[...found.slice(0, 6), ...zoomed.slice(0, 2)].map((f) => `  ${f.what} | ${f.where}`).join("\n")}`);
    expect(checked).toBeGreaterThan(0);
    expect(found.slice(0, 5)).toEqual([]);
    if (!(id in LARGE)) expect(zoomed.slice(0, 5)).toEqual([]);
  }, FULL ? 900_000 : 60_000);
}
