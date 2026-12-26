// What single scenes promise beyond "every value is there": counts of blocks, towers that
// double, one colour per call. And no step of any topic takes long to work out.
import { describe, expect, it } from "vitest";
import { GROWTH_CLASSES } from "../engine/growth";
import { outputOf } from "../engine/types";
import { TRACERS } from "../tracers";
import { defaultInput, POSED, sceneIn } from "./testing";

describe("Big-O", () => {
  const def = TRACERS["big-o-growth"]!, steps = def.trace([5]), scene = sceneIn("en", def, steps);
  it("one block is one step, in every shape and for every n", () => {
    let checked = 0;
    steps.forEach((s, k) => {
      if (!s.chart || s.growth?.atScale) return;
      const { pieces, tags } = scene.pose(k), n = s.chart.n;
      for (let c = 0; c < Math.min(5, s.chart.shown); c++) {
        const blocks = Object.keys(pieces).filter((id) => id.startsWith(`g${c}_`)).length;
        // O(log n) has one row per doubling.
        expect(blocks, `${GROWTH_CLASSES[c]!.label} n=${n}`).toBe(c === 1 ? Math.floor(Math.log2(n)) + 1 : GROWTH_CLASSES[c]!.f(n));
        expect(tags!.find((g) => g.id === `n${c}`)!.t).toBe(String(blocks));
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(20);
  });
  it("ends with n doubling from 1 to 8 and the times at a million, keeping the result", () => {
    const tail = steps.slice(-5);
    expect(tail.map((s) => s.growth?.double ?? (s.growth?.atScale ? "scale" : null))).toEqual([1, 2, 4, 8, "scale"]);
    expect(tail.every((s) => s.marker === null)).toBe(true);
    const original = steps[steps.length - 6]!;
    expect(original.narration.key).toBe("big-o-growth.done");
    expect(outputOf(steps)).toEqual(original.result);
    const last = scene.pose(steps.length - 1).tags!.map((g) => g.t);
    expect(last).toHaveLength(6);
    expect(last.some((t) => t.includes("≈ 17 min"))).toBe(true);
  });
});

it("bits: every tower is twice its neighbour, and those standing add up to the number in work", () => {
  const def = TRACERS["bit-manipulation"]!, steps = def.trace([44, 26]), scene = sceneIn("en", def, steps);
  steps.forEach((s, k) => {
    if (!s.bits?.length) return;
    const { pieces, tags } = scene.pose(k), main = [...s.bits].reverse().find((r) => r.role && r.role !== "idle") ?? s.bits[0]!;
    const up = Object.entries(pieces).filter(([id, p]) => /^p\d+$/.test(id) && !p.ghost).map(([id, p]) => ({ place: Number(id.slice(1)), h: p.h! }));
    expect(up.reduce((sum, t) => sum + 2 ** t.place, 0), `step ${k}`).toBe(main.value);
    // The lowest ones keep a height that can still be seen.
    const real = up.filter((t) => t.h > 0.14);
    for (const t of real) expect(t.h / real[0]!.h).toBeCloseTo(2 ** (t.place - real[0]!.place), 6);
    for (const t of up) expect(tags!.find((g) => g.id === `p${t.place}`)!.t).toBe(String(2 ** t.place));
  });
});

it("recursion: a call has one colour in the tree and on the stack, and none that returned stays there", () => {
  const def = TRACERS["recursion-call-stack"]!, steps = def.trace([5, 7, 2, 9]), scene = sceneIn("en", def, steps);
  steps.forEach((s, k) => {
    const { pieces } = scene.pose(k), frames = (s.stack ?? []).map((e) => pieces[`s${e.id}`]!), top = s.stack?.at(-1);
    for (const f of frames) expect(f.f, `step ${k}`).not.toBe("green");
    if (top) expect(pieces[`s${top.id}`]!.f, `step ${k}`).toBe("yellow");
    for (const n of (s.tree ?? []).filter((q) => q.role === "key")) expect(pieces[`n${n.id}`]!.f, `step ${k}`).toBe("yellow");
  });
});

it("insertion sort lifts the key over its gap", () => {
  const def = TRACERS["insertion-sort"]!, steps = def.trace(defaultInput(def)), scene = sceneIn("en", def, steps);
  const lifted = steps.map((s, k) => [s.lifted, k] as const).filter(([p]) => p !== null);
  expect(lifted.length).toBeGreaterThan(5);
  for (const [p, k] of lifted) {
    const { pieces } = scene.pose(k), items = steps[k]!.items, key = pieces[`c${items[p!]!.id}`]!;
    for (const it of items) if (it !== items[p!]) expect(key.z!, `step ${k}`).toBeGreaterThan(pieces[`c${it.id}`]!.z ?? 0);
  }
});

it("no step takes long to work out (half a frame, in the middle of a run)", () => {
  const slow: string[] = [];
  for (const def of POSED) {
    const steps = def.trace(defaultInput(def)), scene = sceneIn("en", def, steps), took: number[] = [];
    for (let k = 0; k < steps.length; k++) {
      const from = performance.now();
      scene.pose(k);
      took.push(performance.now() - from);
    }
    const median = took.sort((a, b) => a - b)[Math.floor(took.length / 2)]!;
    if (median > 8) slow.push(`${def.id}: ${median.toFixed(1)} ms`);
  }
  expect(slow).toEqual([]);
});
