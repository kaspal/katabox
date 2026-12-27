import { describe, expect, it } from "vitest";
import { parseLayouts, problemShare } from "./layouts";

describe("workspace.layout", () => {
  it("reads the sizes saved before the three layouts, and the wide view's as Code and picture", () => {
    expect(parseLayouts({ main: { problem: 31, work: 69 }, right: { editor: 44, results: 56 }, wide: { "wide-code": 36, "wide-drawing": 64 } })).toEqual({
      text: { main: { problem: 31, work: 69 }, right: { editor: 44, results: 56 } },
      picture: { editor: 36, results: 64 },
    });
  });
  it("opens a pane again that was hidden with the buttons that are gone", () => {
    expect(parseLayouts({ main: { problem: 0, work: 100 }, right: { editor: 60, results: 40 } })).toEqual({ text: { right: { editor: 60, results: 40 } } });
  });
  it("keeps its own form, with a pane dragged to the edge", () => {
    const saved = { layout: "picture", text: { main: { problem: 0, work: 100 } }, picture: { editor: 50, results: 50 } };
    expect(parseLayouts(saved)).toEqual(saved);
  });
  it("ignores what is not a layout", () => {
    for (const v of [null, 3, "text", [], { layout: "wide" }, { text: { main: { problem: "x", work: 1 } } }, { picture: { editor: 90, results: 90 } }, { main: { problem: -5, work: 105 } }]) expect(parseLayouts(v)).toEqual({});
  });
  it("gives the problem room for its tabs, and at most half", () => {
    expect(problemShare(1468)).toBe(31);
    expect(problemShare(1148)).toBeCloseTo(37.5, 0);
    expect(problemShare(600)).toBe(46);
    expect(problemShare(0)).toBe(36);
  });
});
