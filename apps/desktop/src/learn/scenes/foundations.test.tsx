// Stage K6 Foundations lessons: Big-O "shapes of work", bits "switches and towers",
// recursion "the stack is the path".
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { GROWTH_CLASSES } from "../engine/growth";
import { TRACERS } from "../tracers";
import { BigOScene, shapeOf } from "./BigOScene";
import { BITS, focusRow, towerHeight } from "./BitSwitchesScene";
import { outputOf } from "../engine/types";
import "@/i18n";

const tiles = (k: number, n: number) => shapeOf(k, n, null).rows.reduce((a, b) => a + b, 0);

describe("Big-O shapes of work", () => {
  it("one tile is one step: each shape has exactly its class's count", () => {
    for (const n of [1, 2, 3, 8, 16]) {
      for (let k = 0; k < 5; k++) {
        const want = k === 1 ? Math.floor(Math.log2(n)) + 1 : GROWTH_CLASSES[k]!.f(n);
        // O(log n) is drawn as folds: one row per doubling.
        expect(k === 1 ? shapeOf(1, n, null).rows.length : tiles(k, n), `${GROWTH_CLASSES[k]!.label} n=${n}`).toBe(want);
      }
    }
    expect(tiles(5, 4)).toBe(16);
    expect(shapeOf(5, 16, null).capped).toBe(true);
  });

  it("appends n doubling 1 → 8 and the at-scale step, keeping the result", () => {
    const def = TRACERS["big-o-growth"]!;
    const steps = def.trace([5]);
    const tail = steps.slice(-5);
    expect(tail.map((s) => s.growth?.double ?? (s.growth?.atScale ? "scale" : null))).toEqual([1, 2, 4, 8, "scale"]);
    expect(tail.every((s) => s.marker === null)).toBe(true);
    const original = steps[steps.length - 6]!;
    expect(original.narration.key).toBe("big-o-growth.done");
    expect(outputOf(steps)).toEqual(original.result);
  });

  it("shows growth badges while n doubles and times at scale", () => {
    const def = TRACERS["big-o-growth"]!;
    const steps = def.trace([5]);
    const { unmount } = render(<BigOScene step={steps[steps.length - 3]!} instant def={def} maxValue={16} />);
    expect(screen.getByTestId("bigo-scene")).toHaveAttribute("data-mode", "double");
    expect(document.querySelector('[data-badge="×4"]')).not.toBeNull();
    unmount();
    render(<BigOScene step={steps[steps.length - 1]!} instant def={def} maxValue={16} />);
    expect(screen.getByTestId("bigo-scale")).toHaveTextContent("≈ 17 min");
  });
});

describe("bits switches and towers", () => {
  it("draws each tower twice the next, to scale", () => {
    for (let k = 4; k < BITS; k++) expect(towerHeight(k)).toBeCloseTo(2 * towerHeight(k - 1));
  });
  it("stands the towers for the result row, else x", () => {
    expect(focusRow([{ label: "x", value: 44 }, { label: "y", value: 26 }])!.label).toBe("x");
    expect(focusRow([{ label: "x", value: 44 }, { label: "y", value: 26 }, { label: "x & y", value: 8, role: "sorted" }])!.label).toBe("x & y");
  });
});

describe("recursion: one colour per call in tree and stack", () => {
  it("draws the running call yellow in both, waiting calls violet, and no returned frame on the stack", async () => {
    const { RecursionScene } = await import("./RecursionScene");
    const def = TRACERS["recursion-call-stack"]!;
    const steps = def.trace([5, 7, 2, 9]);
    for (const step of steps) {
      const { container, unmount } = render(<RecursionScene step={step} instant def={def} maxValue={99} />);
      const top = container.querySelector('[data-testid=stack] [data-top] [data-tile]');
      const running = container.querySelector('[data-testid=tree] [data-role="key"] [data-tile]');
      if (top && running) expect(top.getAttribute("data-tile")).toBe(running.getAttribute("data-tile"));
      if (top) expect(top.getAttribute("data-tile")).toBe("yellow");
      for (const f of container.querySelectorAll("[data-testid=stack] [data-tile]")) {
        expect(f.getAttribute("data-tile"), "no green (returned) frame stays on the stack").not.toBe("green");
      }
      unmount();
    }
  });
});
