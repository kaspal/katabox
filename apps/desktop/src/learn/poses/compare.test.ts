// Side by side (Compare): every topic that can be compared fits half a pane, in both views
// and three languages; sorts are always bars; and the Colours list says what is drawn there.
import { describe, expect, it } from "vitest";
import { boxesOf, fit, MIN_PX, padsFor, problemsOf, type Rect, type Viewport } from "@katabox/stage/canvas";
import i18n from "@/i18n";
import { wordsOf } from "../canvas/words";
import { canCompare } from "../engine/compare";
import { sceneFor, sceneOf } from ".";
import { legendOf } from "./legend";
import spaces from "./spaces.json";
import { defaultInput, LANGS, POSED, runsOf } from "./testing";

const TOPICS = POSED.filter((d) => canCompare(d, POSED));
/** Half of the stage pane at 1280×720, 1600×970 and 3440×1440. */
const PANES = [[317, 260], [400, 340], [880, 760]] as const;
const PAD: Viewport["pad"] = [24, 24, 24, 24];
const whole = spaces as unknown as Record<string, Record<string, Record<string, { h: number; keepOut: Rect[] }>>>;
/** The counters and the Colours button, as measured; the view switch is elsewhere. */
function controls(id: string, lang: string, w: number, h: number): Rect[] {
  const from = whole[id]![lang]!["1280x720"]!;
  return from.keepOut.filter((r) => r.x < 100).map((r) => (r.y > from.h / 2 ? { ...r, y: h - (from.h - r.y) } : r)).filter((r) => r.x + r.w < w);
}
const sceneBeside = (def: (typeof TOPICS)[number], steps: ReturnType<typeof def.trace>, lang: string) => sceneOf(def, steps, wordsOf(i18n.getFixedT(lang), def), true);

it("covers the sorts and the searches", () => {
  expect(TOPICS.length).toBeGreaterThan(12);
  expect(new Set(TOPICS.map((d) => d.compareGroup)).size).toBeGreaterThan(1);
});

describe.each(TOPICS.map((d) => [d.id, d] as const))("%s", (id, def) => {
  it("nothing is cut, covered or too small in half a pane", () => {
    const steps = def.trace(defaultInput(def)), found: string[] = [];
    for (const lang of LANGS) {
      const scene = sceneBeside(def, steps, lang);
      for (const [w, h] of PANES) {
        const view: Viewport = { w, h, pad: PAD }, keepOut = controls(id, lang, w, h), shown = sceneFor(scene, view, keepOut);
        for (let k = 0; k < steps.length; k++)
          for (const v of shown.shot.only2d ? (["2d"] as const) : (["iso", "2d"] as const))
            for (const what of problemsOf(shown.pose(k), shown.shot, view, v, keepOut)) found.push(`${what} | ${lang} ${w}x${h} ${v} step ${k}`);
      }
    }
    expect(found.slice(0, 5)).toEqual([]);
  });

  it("the Colours list is what is drawn", () => {
    const drawn = new Set<string>();
    let faded = false;
    for (const { steps } of runsOf(def)) {
      const scene = sceneBeside(def, steps, "en");
      steps.forEach((_, k) => {
        for (const p of Object.values(scene.pose(k).pieces)) {
          if (p.ghost || p.f === "slab") continue;
          if (p.dim) faded = true;
          else drawn.add(p.f ?? "sand");
        }
      });
    }
    const legend = legendOf(def, true), listed = new Set<string>(legend.filter((e) => !e.faded && !e.line).map((e) => e.family));
    expect([...drawn].filter((f) => f !== "sand" && !listed.has(f)), "drawn but not listed").toEqual([]);
    expect([...listed].filter((f) => !drawn.has(f)), "listed but never drawn").toEqual([]);
    if (legend.some((e) => e.faded)) expect(faded, "faded pieces").toBe(true);
  });
});

it.each(TOPICS.filter((d) => d.compareGroup === "sort").map((d) => [d.id, d] as const))("%s is a row of bars: taller is larger, and every value has its place", (_, def) => {
  const steps = def.trace(defaultInput(def)), scene = sceneBeside(def, steps, "en");
  steps.forEach((step, k) => {
    const { pieces } = scene.pose(k), at = step.items.map((it) => pieces[`c${it.id}`]!);
    expect(at.every(Boolean), `step ${k}`).toBe(true);
    const order = step.items.map((it, p) => [it.value, at[p]!.h!] as const).sort((a, b) => a[0] - b[0]);
    for (let q = 1; q < order.length; q++) expect(order[q]![1], `step ${k}`).toBeGreaterThanOrEqual(order[q - 1]![1]);
    for (let q = 1; q < at.length; q++) expect(at[q]!.x, `step ${k}`).toBeGreaterThan(at[q - 1]!.x);
  });
});

it("a value too small to read is left out, in both views alike", () => {
  const def = POSED.find((d) => d.id === "bubble-sort")!, steps = def.trace(defaultInput(def)), scene = sceneBeside(def, steps, "en");
  const texts = (w: number, h: number) => {
    const view: Viewport = { w, h, pad: PAD }, { shot, pose } = sceneFor(scene, view, []);
    const shown = Object.values(pose(0).pieces).filter((p) => p.t);
    const size = Math.min(...[0, 1].map((v) => fit(shot, boxesOf(shot), undefined, { ...view, pad: padsFor(shot, view, [], v) }, v).k * 0.5));
    return { count: shown.length, size };
  };
  const small = texts(150, 100), large = texts(1200, 700);
  expect(small).toMatchObject({ count: 0 });
  expect(small.size).toBeLessThan(MIN_PX);
  expect(large.count).toBe(steps[0]!.items.length);
});
