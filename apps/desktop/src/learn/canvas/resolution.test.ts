import { describe, expect, it } from "vitest";
import { MAX_PIXELS, scaleFor } from "./resolution";

describe("canvas pixels per CSS pixel", () => {
  it("leaves panes that fit to the stage", () => {
    expect(scaleFor(802, 670, 1)).toBeUndefined();
    expect(scaleFor(968, 780, 1.5)).toBeUndefined();
  });
  it("matches the screen on a very large pane, so text stays sharp", () => {
    expect(scaleFor(1759, 1069, 1)).toBe(1);
    expect(scaleFor(1400, 850, 1.25)).toBe(1.25);
  });
  it("never draws more than the limit", () => {
    for (const ratio of [0.8, 1, 1.25, 1.5, 2, 3])
      for (const [w, h] of [[1200, 1000], [1759, 1069], [2600, 1900], [3400, 2000]] as const)
        expect(w * h * (scaleFor(w, h, ratio) ?? 2) ** 2).toBeLessThanOrEqual(MAX_PIXELS * 1.0001);
  });
});
