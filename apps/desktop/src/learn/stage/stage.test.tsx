// The stage vocabulary for Learn scenes (ADR 0042): step tags, the role → family mapping and
// the tile's structure (the face stays the first rect, so outline cues stay testable).
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { FAMILIES } from "@katabox/stage";
import type { Role, Step } from "../engine/types";
import { stepTag } from "./stepTag";
import { BRIDGE_THEME, ROLE_FAMILY, Tile } from "./tiles";

const step = (over: Partial<Step> = {}): Step =>
  ({
    items: [],
    roles: {},
    pointers: [],
    range: null,
    lifted: null,
    counters: [0, 0],
    vars: {},
    line: 1,
    narration: { key: "linear.check" },
    ...over,
  }) as unknown as Step;

describe("stepTag", () => {
  it("names the first and the last step", () => {
    expect(stepTag(step(), 0, 5)).toBe("start");
    expect(stepTag(step(), 4, 5)).toBe("done");
  });
  it("reads the roles of a middle step", () => {
    expect(stepTag(step({ roles: { 1: "compare" } }), 2, 5)).toBe("compare");
    expect(stepTag(step({ roles: { 1: "compare", 2: "swap" } }), 2, 5)).toBe("move");
    expect(stepTag(step({ lifted: 1 }), 2, 5)).toBe("key");
    expect(stepTag(step({ roles: { 0: "sorted" } }), 2, 5)).toBe("place");
    expect(stepTag(step(), 2, 5)).toBe("step");
  });
  it("says found when the narration does, even on the last step", () => {
    expect(stepTag(step({ narration: { key: "linear.found" } } as Partial<Step>), 4, 5)).toBe("found");
  });
});

describe("tiles", () => {
  it("map every role to a stage family", () => {
    for (const role of ["idle", "out", "pivot", "compare", "swap", "sorted", "key"] as Role[]) {
      expect(FAMILIES).toContain(ROLE_FAMILY[role]);
    }
  });
  it("bridge the stage theme to the family tokens", () => {
    expect(BRIDGE_THEME.fam.blue).toEqual(["var(--fam-blue-top)", "var(--fam-blue-base)", "var(--fam-blue-side)"]);
    expect(BRIDGE_THEME.ink).toBe("var(--ol)");
  });
  it("draw the drop first and the outlined face as the first rect", () => {
    const { container } = render(
      <svg>
        <Tile w={40} h={40} family="orange" dash="5 3" />
      </svg>,
    );
    const g = container.querySelector("[data-tile=orange]")!;
    expect(g.firstElementChild?.tagName.toLowerCase()).toBe("path");
    const face = g.querySelector("rect")!;
    expect(face.getAttribute("stroke-dasharray")).toBe("5 3");
    expect(face.style.stroke).toBe("var(--ol)");
  });
});
