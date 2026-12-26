// The drawings with invented data (ADR 0049): what a reader could not see or read, in the
// short bottom panel, "Open larger" and the wide view; and what a step moves.
import { describe, expect, it } from "vitest";
import { ZOOMED, problemsOf, type Viewport } from "@katabox/stage/canvas";
import { sceneFor } from "@/learn/poses";
import { heightFor, placeTree, settle, vizScene, VIZ_PAD, type VizScene } from "@/workspace/debug/visualize/poses";
import { SAMPLES, Snap, modelOf, stepOf } from "@/workspace/debug/visualize/samples";
import { NO_CHANGES } from "@/workspace/debug/visualize/diff";
import { PANES } from "@/workspace/debug/visualize/panes";

const WORDS = [{ end: "end" }, { end: "fim" }];
/** Widths of the drawing's pane as measured in the app at 1024 to 3440 px, and its height. */
const SPACES: { name: string; w: number; pane: keyof typeof PANES }[] = [
  ...[330, 520, 760, 1300, 2050].map((w) => ({ name: `panel ${w}`, w, pane: "panel" as const })),
  ...[560, 1070].map((w) => ({ name: `large ${w}`, w, pane: "large" as const })),
  ...[480, 900, 1900].map((w) => ({ name: `wide ${w}`, w, pane: "wide" as const })),
];

function faults(name: string, changed: boolean): string[] {
  const { model, changes } = SAMPLES[name]!(), ch = changed ? changes : NO_CHANGES, out: string[] = [];
  // Most drawings hold no words: one that is the same in both languages is checked once.
  const said = new Set<string>();
  for (const words of WORDS) for (const s of SPACES) {
    const { kmax, least, most } = PANES[s.pane], v = vizScene(model, words, ch, undefined, kmax);
    const h = heightFor(v, s.w, least, most), view: Viewport = { w: s.w, h, pad: VIZ_PAD }, shown = sceneFor(v, view, []);
    const same = s.name + JSON.stringify(shown.pose(0));
    if (said.has(same)) continue;
    said.add(same);
    for (const side of ["iso", "2d"] as const)
      for (const what of problemsOf(shown.pose(0), shown.shot, view, side, [])) if (!what.endsWith(ZOOMED)) out.push(`${what} | ${s.name}x${h} ${side}`);
  }
  return out;
}

describe("Visualizer drawings, invented data (ADR 0049)", () => {
  it.each(Object.keys(SAMPLES).flatMap((name) => [[name, "after a change", true], [name, "at rest", false]] as const))("%s, %s: nothing cut, covered or too small", (name, _, changed) => {
    expect([...new Set(faults(name, changed))].slice(0, 6)).toEqual([]);
  // Ten thousand cells take half a minute, and more beside other tests.
  }, 180_000);
});

const list = (values: number[], order: number[]) => {
  const s = new Snap();
  return { snap: s.done("x", s.list(values, { order })) };
};
const pieceAt = (v: VizScene, id: string) => v.pose(0).pieces[id]!;

describe("What a step moves", () => {
  it("keeps a node's piece when it moves in its list", () => {
    const from = list([1, 2, 3], [0, 1, 2]), to = list([3, 1, 2], [2, 0, 1]);
    const a = vizScene(modelOf(from), WORDS[0]!), { model, changes } = stepOf(from, to), b = vizScene(model, WORDS[0]!, changes, a.extent);
    expect(pieceAt(a, "ni2")).toMatchObject({ t: "3" });
    expect(pieceAt(b, "ni2")).toMatchObject({ t: "3", x: 0 });
    expect(pieceAt(a, "ni2").x).toBeGreaterThan(2);
  });

  it("marks a change with a plate and a lift, not colour alone", () => {
    const { model, changes } = SAMPLES["array, a swap"]!(), p = vizScene(model, WORDS[0]!, changes).pose(0);
    expect(Object.keys(p.pieces).filter((k) => k.startsWith("r"))).toEqual(["r1", "r4"]);
    expect(p.pieces["c1"]!.z).toBeGreaterThan(p.pieces["c0"]!.z!);
    expect(p.pieces["r1"]!.w!).toBeGreaterThan(p.pieces["c1"]!.w!);
  });

  it("marks a moved pointer in words, and says when it is past the end", () => {
    const { model, changes } = SAMPLES["array, five pointers past the end"]!();
    expect(vizScene(model, WORDS[0]!, changes).pose(0).pins!.map((p) => p.t)).toContain("i (end) •");
  });

  it("keeps the size it was drawn at until the value has clearly changed", () => {
    expect(settle(undefined, { n: 5 })).toEqual({ n: 5 });
    expect(settle({ n: 10 }, { n: 8 })).toEqual({ n: 10 });
    expect(settle({ n: 10 }, { n: 12 })).toEqual({ n: 12 });
    expect(settle({ n: 60 }, { n: 5 })).toEqual({ n: 5 });
  });

  it("cuts long values and keeps all of them for the pointer", () => {
    const v = vizScene(SAMPLES["array of strings"]!().model, WORDS[0]!);
    expect([...v.pose(0).pieces["c0"]!.t!]).toHaveLength(14);
    expect(v.full.get("c0")).toContain("a rather long string, cut on the drawing");
  });

  it("puts tree nodes on their own side, never two in one place", () => {
    for (const name of ["tree of 127", "tree, all to the left", "tree, lone children on their sides"]) {
      const m = SAMPLES[name]!().model;
      if (m.kind !== "tree") throw new Error(name);
      const x = placeTree(m);
      m.nodes.forEach((n, i) => {
        if (n.left !== null) expect(x[n.left]!).toBeLessThan(x[i]!);
        if (n.right !== null) expect(x[n.right]!).toBeGreaterThan(x[i]!);
      });
      for (let d = 0; d < 7; d++) {
        const row = m.nodes.flatMap((n, i) => (n.depth === d ? [x[i]!] : [])).sort((a, b) => a - b);
        for (let k = 1; k < row.length; k++) expect(row[k]! - row[k - 1]!).toBeGreaterThan(0.99);
      }
    }
  });
});
