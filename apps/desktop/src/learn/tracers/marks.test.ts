// What a step shows must agree with what it says: marks, counters, variables and notes of
// single tracers, each one wrong at some point (found by the mobile build, 2026-12-25).
import { describe, expect, it } from "vitest";
import i18n, { initI18n } from "@/i18n";
import { caseInputs } from "../engine/cases";
import type { Step } from "../engine/types";
import { TRACERS } from ".";

initI18n("en");

const def = (id: string) => TRACERS[id]!;
const preset = (id: string, name: string) => def(id).trace(caseInputs(def(id)).find((c) => c.name === name)!.input);
const everyRun = (id: string) => caseInputs(def(id)).map((c) => def(id).trace(c.input));
const say = (s: Step, lang = "en") => i18n.getFixedT(lang)(`learn.narration.${s.narration.key}` as "learn.title", s.narration.params as never) as unknown as string;

describe("statements", () => {
  it("max-flow takes flow back in the preset named after it", () => {
    const steps = preset("max-flow", "take-it-back");
    const label = steps.map((s) => s.graph!.edges.find((e) => e.u === 1 && e.v === 2)!.label);
    expect([...new Set(label)]).toEqual(["0/1", "1/1"]);
    expect(label.lastIndexOf("1/1")).toBeLessThan(label.length - 1);
    expect(label.at(-1)).toBe("0/1");
    expect(steps).toHaveLength(25);
    expect(steps.at(-1)!.result).toEqual([2]);
  });

  it("open addressing names a tombstone, never its stored -2", () => {
    const steps = everyRun("open-addressing").flat();
    for (const lang of ["en", "es", "pt-BR"]) for (const s of steps) expect(say(s, lang)).not.toContain("-2");
    expect(steps.some((s) => s.narration.key === "open-addressing.probe_tombstone")).toBe(true);
  });

  it("no stale entry comes out of the queue on a grid with entry costs", () => {
    expect(everyRun("grid-dijkstra").flat().filter((s) => s.marker === "stale")).toEqual([]);
  });
});
