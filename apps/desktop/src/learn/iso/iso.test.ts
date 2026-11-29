// Iso views (ADR 0042, K3): every allow-listed topic builds an Iso frame for each step of its
// default trace, quickly (a step change must stay under one 60 Hz frame), from the snapshot
// only, and with the same items as the 2D scene.
import { describe, expect, it } from "vitest";
import { PAPER, countNodes, toSvgString } from "@katabox/stage";
import { TRACERS } from "../tracers";
import { ISO_TOPICS } from "../isoTopics";
import { ISO_KINDS, isoScene } from "./isoScene";
import { defaultTrace } from "./testTrace";

describe("iso allow-list", () => {
  it("lists only topics whose scene has an Iso builder", () => {
    for (const id of ISO_TOPICS) {
      const def = TRACERS[id];
      expect(def, id).toBeDefined();
      expect(ISO_KINDS, `${id}: ${def!.scene}`).toContain(def!.scene);
    }
  });

  it.each([...ISO_TOPICS])("%s builds every step in under 16 ms, deterministically", (id) => {
    const def = TRACERS[id]!;
    const { steps, maxValue } = defaultTrace(def);
    expect(steps.length).toBeGreaterThan(1);
    // One warm-up build: a graph's force layout is computed once per shape and cached; it is
    // not a per-step cost.
    isoScene({ step: steps[0]!, scene: def.scene, maxValue, theme: PAPER, alt: "x" });
    let worst = 0;
    for (const step of steps) {
      const t0 = performance.now();
      const out = isoScene({ step, scene: def.scene, maxValue, theme: PAPER, alt: "x" });
      worst = Math.max(worst, performance.now() - t0);
      expect(out.layers.reduce((n, l) => n + countNodes(l), 0)).toBeGreaterThan(3);
    }
    // Generous for a shared CI runner; the measured times are far below (report).
    expect(worst, `${id}: slowest step ${worst.toFixed(2)} ms`).toBeLessThan(16);
    const a = isoScene({ step: steps[1]!, scene: def.scene, maxValue, theme: PAPER, alt: "x" });
    const b = isoScene({ step: steps[1]!, scene: def.scene, maxValue, theme: PAPER, alt: "x" });
    expect(a.layers.map(toSvgString).join("")).toBe(b.layers.map(toSvgString).join(""));
  });

  it("draws one prism per visible item of an array row", () => {
    const def = TRACERS["linear-search"]!;
    const { steps, maxValue } = defaultTrace(def);
    const svg = isoScene({ step: steps[0]!, scene: def.scene, maxValue, theme: PAPER, alt: "x" }).layers.map(toSvgString).join("");
    for (const it of steps[0]!.items) expect(svg).toContain(`iso-${it.id}"`);
  });
});

describe("iso face text", () => {
  it("sizes top-face text in ground units (the stage scales it into perspective)", () => {
    const def = TRACERS["bubble-sort"]!;
    const { steps, maxValue } = defaultTrace(def);
    const svg = isoScene({ step: steps[0]!, scene: def.scene, maxValue, theme: PAPER, alt: "x" }).layers.map(toSvgString).join("");
    const sizes = [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(Math.max(...sizes)).toBeLessThan(1);
  });
});
