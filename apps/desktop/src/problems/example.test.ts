// The picture of example 1 for every built-in problem (ADR 0052): the values are the public
// test's own, nothing is covered, cut or too small, and long values say how much is shown.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { problemsOf, type Viewport } from "@katabox/stage/canvas";
import type { JsonValue } from "@/bindings";
import { callsOf, partsOf, pictureOf } from "./example";

const ROOT = path.resolve(process.cwd(), "../../content/problems");
type Sig = { name: string; params: { name: string; type: string }[]; returns: string };
/** The few lines of problem.toml this needs. */
function read(id: string): { sig: Sig; test: { input: Record<string, JsonValue>; output: JsonValue } } | null {
  const toml = readFileSync(path.join(ROOT, id, "problem.toml"), "utf8");
  const sig = /\[signature\]([\s\S]*?)(\n\[|$)/.exec(toml)?.[1];
  if (!sig) return null;
  const params = [...sig.matchAll(/\{\s*name = "([^"]+)",\s*type = "([^"]+)"\s*\}/g)].map((m) => ({ name: m[1]!, type: m[2]! }));
  const dir = path.join(ROOT, id, "tests/public"), file = readdirSync(dir).filter((f) => f.endsWith(".json")).sort()[0]!;
  return { sig: { name: "f", params, returns: /returns = "([^"]+)"/.exec(sig)![1]! }, test: JSON.parse(readFileSync(path.join(dir, file), "utf8")) };
}
const ALL = readdirSync(ROOT).filter((d) => !d.includes(".")).sort();
/** The preview's picture at the sizes of the app's windows. */
const PANES: Viewport[] = [[690, 376], [520, 300], [420, 230], [1080, 560]].map(([w, h]) => ({ w: w!, h: h!, pad: [44, 16, 16, 16] }));

describe("the first example of every problem", () => {
  const seen = { drawn: 0, text: [] as string[], calls: 0, other: 0 };
  it.each(ALL)("%s", (id) => {
    const p = read(id);
    if (!p) return void seen.other++;
    const { inputs, output } = partsOf(id, p.sig, p.test);
    // The text is the whole value, whatever the picture shows.
    expect(inputs.map((x) => JSON.parse(x.text))).toEqual(p.sig.params.map((x) => p.test.input[x.name]));
    expect(JSON.parse(output.text)).toEqual(p.test.output);
    if (callsOf(p.sig, p.test)) return void seen.calls++;
    const at = PANES.map((view) => {
      const p = pictureOf(inputs, output, "output", view), scene = p?.scene;
      if (scene) for (const k of [0, 1]) for (const v of ["iso", "2d"] as const) expect(problemsOf(scene.pose(k), scene.shot, view, v, []), `${view.w}x${view.h} ${v} step ${k}`).toEqual([]);
      return !!scene;
    });
    if (at[0]) seen.drawn++;
    else seen.text.push(id);
  });
  it("draws most of those that have something to draw", () => {
    process.env.KB_EXAMPLES && process.stdout.write(`${JSON.stringify(seen)}\n`);
    // Only single numbers and long texts are left.
    expect(seen.drawn).toBeGreaterThan(145);
    expect(seen.text.length).toBeLessThan(15);
    expect(seen.calls).toBe(9);
  });
});
