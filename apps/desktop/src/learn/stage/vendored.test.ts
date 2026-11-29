// The vendored stage package (ADR 0042) resolves through the workspace, type-checks under the
// app's tsconfig and renders with the app's React and jsdom. Its own tests run upstream in
// katabox-stage; this only proves the copy in packages/stage plugs in.
import { describe, expect, it } from "vitest";
import { cell2, countNodes, h, INK, PAPER, BLUEPRINT, themeOf, toDom } from "@katabox/stage";
import { Stage } from "@katabox/stage/react";

describe("vendored stage", () => {
  it("exposes the three themes", () => {
    expect([PAPER.id, INK.id, BLUEPRINT.id]).toEqual(["paper", "ink", "blueprint"]);
    expect(themeOf("nope").id).toBe("paper");
  });

  it("draws a flat cell into the DOM", () => {
    const svg = h("svg", {}, [cell2(PAPER, 0, 0, { fam: "blue", text: 7 })]);
    expect(countNodes(svg)).toBeGreaterThan(2);
    const el = toDom(svg);
    expect(el.textContent).toContain("7");
  });

  it("ships the React layer", () => {
    expect(typeof Stage).toBe("function");
  });
});
