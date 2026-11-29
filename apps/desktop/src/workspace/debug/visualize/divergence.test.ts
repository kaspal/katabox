// D3: the alignment of your stops with the reference's (three fixtures: an early divergence,
// a late one, none), plus the return-value fallback when no names match.
import { describe, expect, it } from "vitest";
import { firstDivergence, type Side } from "./divergence";

const stop = (line: number, vars: Record<string, string>) => ({ line, vars });

describe("firstDivergence", () => {
  it("diverges early: the first call's argument differs", () => {
    const mine: Side = { stops: [stop(2, { lo: "0", hi: "4" }), stop(2, { lo: "0", hi: "2" })], returned: "7" };
    const ref: Side = { stops: [stop(5, { lo: "0", hi: "5" }), stop(5, { lo: "0", hi: "2" })], returned: "9" };
    expect(firstDivergence(mine, ref)).toEqual({ kind: "variable", index: 0, name: "hi", mine: "4", reference: "5", compared: ["hi"] });
  });

  it("diverges late: the stops agree until the fourth call", () => {
    const calls = (n: number, last: string) =>
      Array.from({ length: n }, (_, i) => stop(3, { n: String(i), acc: i === 3 ? last : String(i * 2) }));
    const mine: Side = { stops: calls(5, "5"), returned: "10" };
    const ref: Side = { stops: calls(5, "6"), returned: "12" };
    const d = firstDivergence(mine, ref);
    expect(d).toMatchObject({ kind: "variable", index: 3, name: "acc", mine: "5", reference: "6" });
  });

  it("never diverges: same stops, same result", () => {
    const side: Side = { stops: [stop(2, { nums: "[1, 2]", target: "3" })], returned: "[0, 1]" };
    expect(firstDivergence(side, { ...side, stops: [stop(4, { nums: "[1, 2]", target: "3" })] })).toEqual({
      kind: "none",
      compared: ["nums", "target"],
      namesMatched: true,
    });
  });

  it("compares the return values only when no variable names match, and says so", () => {
    const mine: Side = { stops: [stop(2, { xs: "[3]" })], returned: "[0, 1]" };
    const ref: Side = { stops: [stop(2, { nums: "[3]" })], returned: "[1, 0]" };
    expect(firstDivergence(mine, ref)).toEqual({ kind: "return", mine: "[0, 1]", reference: "[1, 0]", compared: [], namesMatched: false });
  });

  it("reports a different number of calls once the shared stops agree", () => {
    const mine: Side = { stops: [stop(2, { n: "3" }), stop(2, { n: "2" })], returned: "1" };
    const ref: Side = { stops: [stop(2, { n: "3" }), stop(2, { n: "2" }), stop(2, { n: "1" })], returned: "1" };
    expect(firstDivergence(mine, ref)).toMatchObject({ kind: "stops", index: 2, mine: 2, reference: 3 });
  });

  it("agrees on the parameters but differs in the result (a typical wrong answer)", () => {
    const mine: Side = { stops: [stop(2, { nums: "[4, 11, 7]", target: "13" })], returned: "[0, 1]" };
    const ref: Side = { stops: [stop(5, { nums: "[4, 11, 7]", target: "13" })], returned: "[1, 2]" };
    expect(firstDivergence(mine, ref)).toMatchObject({ kind: "return", namesMatched: true, compared: ["nums", "target"] });
  });
});
