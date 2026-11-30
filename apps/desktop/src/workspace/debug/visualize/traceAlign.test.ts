// B1: lining up your trace and the reference's.
import { describe, expect, it } from "vitest";
import { alignTraces, arrayParams, loopIndexes, type TraceStop } from "./traceAlign";

const st = (line: number, vars: Record<string, string | number>): TraceStop => ({
  line,
  vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])),
});
const nums = "[2, 7, 11, 15]";

/** Every step of each side appears, in order, and the pairs only move forward. */
function covers(pairs: [number | null, number | null][], n: number, m: number) {
  const a = pairs.map((p) => p[0]).filter((x) => x !== null);
  const b = pairs.map((p) => p[1]).filter((x) => x !== null);
  expect([...new Set(a)]).toEqual(Array.from({ length: n }, (_, k) => k));
  expect([...new Set(b)]).toEqual(Array.from({ length: m }, (_, k) => k));
  for (let k = 1; k < pairs.length; k++) {
    expect(pairs[k]![0]! >= pairs[k - 1]![0]!).toBe(true);
    expect(pairs[k]![1]! >= pairs[k - 1]![1]!).toBe(true);
  }
}

describe("alignTraces", () => {
  it("aligns by a loop index over the same parameter (brute force vs hash map)", () => {
    // Brute force: i outer, j inner (j resets, so it is not an index of progress).
    const mine = [
      st(2, { nums, target: 9 }),
      st(3, { nums, target: 9, i: 0 }),
      st(4, { nums, target: 9, i: 0, j: 1 }),
      st(5, { nums, target: 9, i: 0, j: 1 }),
      st(4, { nums, target: 9, i: 0, j: 2 }),
      st(3, { nums, target: 9, i: 1, j: 3 }),
      st(4, { nums, target: 9, i: 1, j: 2 }),
    ];
    // Hash map: one pass with k.
    const reference = [
      st(2, { nums, target: 9 }),
      st(3, { nums, target: 9, seen: "{}", k: 0 }),
      st(4, { nums, target: 9, seen: "{}", k: 0 }),
      st(3, { nums, target: 9, seen: "{2: 0}", k: 1 }),
    ];
    const al = alignTraces(mine, reference, arrayParams({ nums: [2, 7, 11, 15], target: 9 }));
    expect(al.mode).toBe("index");
    if (al.mode !== "index") return;
    expect(al.mine).toEqual({ name: "i", param: "nums" });
    expect(al.reference).toEqual({ name: "k", param: "nums" });
    covers(al.pairs, mine.length, reference.length);
    // While you are on i = 0 (steps 1-4), the reference stays on k = 0 (steps 1-2).
    for (const [a, b] of al.pairs) if (a! >= 1 && a! <= 4) expect(b! <= 2).toBe(true);
    // i = 1 meets k = 1.
    expect(al.pairs).toContainEqual([5, 3]);
  });

  it("pairs indexes through a parameter both fit; without an index it is proportional", () => {
    const mine = [st(1, { i: 0 }), st(2, { i: 1 }), st(3, { i: 2 })];
    const reference = [st(1, { k: 0 }), st(2, { k: 9 })];
    // k = 9 fits only b (len 12); i fits a and b: they share b.
    const al = alignTraces(mine, reference, { a: 3, b: 12 });
    expect(al.mode === "index" && al.reference.param).toBe("b");
    expect(alignTraces(mine, reference, { a: 3 }).mode).toBe("proportional");
    const none = alignTraces(mine, [st(1, { x: "a" }), st(2, { x: "b" })], { a: 3 });
    expect(none.mode).toBe("proportional");
  });

  it("proportional: step k of n pairs with round(k·m/n) of m, for unequal lengths", () => {
    const mk = (n: number) => Array.from({ length: n }, (_, k) => st(k + 1, { s: `"${k}"` }));
    const al = alignTraces(mk(6), mk(3), {});
    expect(al.mode).toBe("proportional");
    expect(al.pairs).toEqual([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 2],
      [4, 2],
      [5, 2],
    ]);
    covers(al.pairs, 6, 3);
    const flipped = alignTraces(mk(2), mk(5), {});
    covers(flipped.pairs, 2, 5);
    expect(flipped.pairs).toHaveLength(5);
  });

  it("an empty trace pairs with nothing", () => {
    expect(alignTraces([], [], {}).pairs).toEqual([]);
    expect(alignTraces([], [st(1, {}), st(2, {})], {}).pairs).toEqual([
      [null, 0],
      [null, 1],
    ]);
    expect(alignTraces([st(1, { i: 0 }), st(2, { i: 1 })], [], { nums: 4 }).pairs).toEqual([
      [0, null],
      [1, null],
    ]);
  });

  it("loop indexes: only growing ints inside the array, not the parameters themselves", () => {
    const stops = [st(1, { nums, i: 0, lo: 3, best: -5 }), st(2, { nums, i: 2, lo: 1, best: -1 }), st(3, { nums, i: 4, lo: 1, best: 9 })];
    const found = loopIndexes(stops, { nums: 4 });
    expect(found.map((f) => f.name)).toEqual(["i"]);
  });
});
