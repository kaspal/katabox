// A canvas says nothing by itself: the sentence and the list that say what is on it.
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import i18n from "@/i18n";
import type { Step } from "../engine/types";
import { defaultInput, LANGS, POSED } from "../poses/testing";
import { TRACERS } from "../tracers";
import { SceneFallback, sceneSummary } from "./describe";

const step = (values: [number, number][], extra: Partial<Step> = {}): Step => ({
  items: values.map(([id, value]) => ({ id, value })),
  roles: {},
  lifted: null,
  pointers: [],
  range: null,
  counters: { comparisons: 0, moves: 0, writes: 0 },
  narration: { key: "quick-sort.ready" },
  marker: null,
  vars: {},
  ...extra,
});
const t = i18n.getFixedT("en");
const listed = () => within(screen.getByTestId("scene-fallback")).getAllByRole("listitem").map((li) => li.textContent);

describe("a step in words", () => {
  it("says the values, their roles and the active range, and lists every value by position", () => {
    const s = step([[0, 5], [1, 9], [2, 2]], { roles: { 0: "compare", 2: "pivot" }, range: [0, 2] });
    expect(sceneSummary(t, s)).toBe("Values in order: 5, 9, 2. Comparing positions 0. Pivot 2 at position 2. Active range: positions 0 to 2.");
    render(<SceneFallback t={t} step={s} def={TRACERS["bubble-sort"]!} />);
    expect(listed()).toEqual(["Position 0: 5, Comparing", "Position 1: 9, Not yet placed", "Position 2: 2, Pivot"]);
  });

  it("names a role as the topic does, and says which key is lifted", () => {
    const s = step([[0, 3], [1, 8]], { roles: { 0: "swap", 1: "key" }, lifted: 1 });
    expect(sceneSummary(t, s)).toContain("Key 8 lifted above position 1.");
    render(<SceneFallback t={t} step={s} def={TRACERS["insertion-sort"]!} />);
    expect(listed()[0]).toContain("Shifting");
  });

  it.each(LANGS)("describes the first, middle and last step of every topic (%s)", (lang) => {
    const own = i18n.getFixedT(lang);
    for (const def of POSED) {
      const steps = def.trace(defaultInput(def));
      for (const k of [0, Math.floor(steps.length / 2), steps.length - 1]) {
        const { unmount } = render(<SceneFallback t={own} step={steps[k]!} def={def} />);
        const said = `${sceneSummary(own, steps[k]!)} ${screen.getByTestId("scene-fallback").textContent}`;
        expect(said.trim().length, `${def.id} step ${k}`).toBeGreaterThan(10);
        expect(said, `${def.id} step ${k}`).not.toMatch(/learn\.|\{\{/);
        unmount();
      }
    }
  });
});
