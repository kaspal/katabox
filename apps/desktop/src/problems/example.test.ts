// The picture of example 1 for every built-in problem (ADR 0052): the values are the public
// test's own, nothing is covered, cut or too small, and long values say how much is shown.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { problemsOf, type Viewport } from "@katabox/stage/canvas";
import type { JsonValue } from "@/bindings";
import { callsOf, partsOf, pictureOf, versusOf, type VersusMark } from "./example";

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

describe("what was expected over what came back", () => {
  const WORDS = { expected: "expected", yours: "yours", shouldBe: (v: string) => `should be ${v}`, extra: "extra", missing: "missing" };
  const VIEW: Viewport = { w: 690, h: 280, pad: [16, 16, 16, 16] };
  const of = (returns: string, a: JsonValue, b: JsonValue, mark?: VersusMark, view = VIEW) => {
    const scene = versusOf(returns, a, b, WORDS, view, mark);
    // Both parts fit, nothing covered, whichever view is chosen.
    if (scene) for (const v of ["iso", "2d"] as const) for (const k of [0, 1]) expect(problemsOf(scene.pose(k), scene.shot, view, v, []), `${v} ${k}`).toEqual([]);
    return scene;
  };
  it("draws in the least room a small window gives", () => {
    const small = { w: 430, h: 168, pad: VIEW.pad.map((x, k) => (k % 2 ? x : 8)) as Viewport["pad"] };
    expect(of("int[]", [1, 2, 3, 4, 5], [1, 2, 9, 4, 5], "word", small)).not.toBeNull();
  });
  const words = (scene: ReturnType<typeof of>) => JSON.stringify(scene!.pose(1));

  it("says at the first differing place what should be there", () => {
    expect(words(of("int[]", [1, 5, 3], [1, 8, 9]))).toContain("should be 5");
    expect(words(of("int[]", [1, 5, 3], [1, 8, 9]))).not.toContain("should be 3");
    expect(words(of("string[]", ["ana", "al"], ["ana", "bo"]))).toMatch(/should be .*al/);
  });
  it("names one too many and one too few", () => {
    expect(words(of("int[]", [1, 2], [1, 2, 3]))).toContain("extra");
    expect(words(of("int[]", [1, 2, 3], [1, 2]))).toContain("missing");
  });
  it("marks nothing for a passed test, and only places where the order is free", () => {
    for (const mark of ["none", "places"] as const) expect(words(of("int[]", [1, 2], [2, 1], mark))).not.toContain("should be");
    expect(words(of("int[]", [1, 2], [2, 1], "none"))).not.toBe(words(of("int[]", [1, 2], [2, 1], "places")));
  });
  it("draws lists, trees and grids the same way", () => {
    expect(words(of("ListNode", [1, 2, 3], [1, 3, 2]))).toContain("should be 2");
    expect(of("TreeNode", [1, 2, 3], [1, 3, 2])).not.toBeNull();
    expect(of("int[][]", [[1, 2], [3, 4]], [[1, 2], [4, 3]])).not.toBeNull();
  });
  it("leaves what cannot be drawn alike, or differs only beyond the drawn part, to the text", () => {
    expect(of("int", 3, 4)).toBeNull();
    const long = Array.from({ length: 300 }, (_, k) => k);
    expect(of("int[]", long, [...long.slice(0, 299), -1])).toBeNull();
  });
});
