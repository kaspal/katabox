// The layout check (ADR 0049): every step of every run, in both views and three languages,
// on the stage sizes measured in the app (`spaces.json`: window size → stage size and the
// rectangles of the controls that lie on it). Split over `layout-<n>.test.ts` to run in
// parallel. The whole matrix takes minutes, so `pnpm test` checks each topic's own input on
// the smallest and the largest stage; `KB_LAYOUT_FULL=1` adds every preset and every size.
import { expect, test } from "vitest";
import { problemsOf, ZOOMED, type Rect, type Viewport } from "@katabox/stage/canvas";
import spaces from "./spaces.json";
import { sceneFor } from ".";
import { LANGS, POSED, runsOf, sceneIn, type Lang } from "./testing";

type Space = { w: number; h: number; keepOut: Rect[] };
const SPACES = spaces as unknown as Record<string, Record<Lang, Record<string, Space>>>;
const PAD: Viewport["pad"] = [24, 24, 24, 24];

const FULL = process.env.KB_LAYOUT_FULL === "1";
const QUICK = ["1280x720", "1920x1080"];

export type Found = { what: string; where: string };

/** What a reader could not see or read, as `problemsOf` reports it. `zoomed` holds what is
 * covered only because the scene is larger than the stage. */
export function layoutProblems(id: string): { checked: number; found: Found[]; zoomed: Found[] } {
  const def = POSED.find((d) => d.id === id)!;
  const found: Found[] = [], zoomed: Found[] = [];
  let checked = 0;
  for (const { name, steps } of runsOf(def).slice(0, FULL ? undefined : 1)) {
    // A picture whose labels read the same in another language is the same picture.
    const seen = new Set<string>();
    for (const lang of LANGS) {
      const scene = sceneIn(lang, def, steps);
      for (const [size, s] of Object.entries(SPACES[id]![lang])) {
        if (!FULL && !QUICK.includes(size)) continue;
        const shown = sceneFor(scene, { w: s.w, h: s.h, pad: PAD }, s.keepOut);
        steps.forEach((_, k) => {
          const pose = shown.pose(k), text = JSON.stringify(pose);
          const key = `${text}${s.w},${s.h},${JSON.stringify(s.keepOut)}`;
          if (seen.has(key)) return;
          seen.add(key);
          for (const v of ["iso", "2d"] as const) {
            checked++;
            for (const what of problemsOf(pose, shown.shot, { w: s.w, h: s.h, pad: PAD }, v, s.keepOut))
              (what.endsWith(ZOOMED) ? zoomed : found).push({ what, where: `${name} ${lang} ${size} ${v} step ${k}` });
          }
        });
      }
    }
  }
  return { checked, found, zoomed };
}

const SHARDS = 8;
export function checkShard(n: number) {
  test.each(POSED.filter((_, k) => k % SHARDS === n).map((d) => d.id))("%s: nothing cut, covered or too small", (id) => {
    const { checked, found } = layoutProblems(id);
    expect(checked).toBeGreaterThan(0);
    expect(found.slice(0, 5)).toEqual([]);
  }, FULL ? 900_000 : 60_000);
}
