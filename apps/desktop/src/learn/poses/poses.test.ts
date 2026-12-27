// The pose builders (ADR 0049): what a step holds is in its pose, ids are stable, and the
// way there never goes through a neighbour.
import { describe, expect, it } from "vitest";
import { MOVE_MS, Motion, THEME_NAMES, THEMES, boxesOf, contrast, labelColour, FAMILIES, solidOf, type Pose } from "@katabox/stage/canvas";
import { DELAY_MS, SPEEDS } from "../engine/usePlayer";
import type { Item, Step, TracerDef } from "../engine/types";
import { PACE } from "../canvas/pace";
import { LANGS, POSED, defaultInput, runsOf, sceneIn } from "./testing";
import { travel } from "./travel";

/** The texts a step must show, by the id of the piece that shows them. */
function expected(def: TracerDef, step: Step): [id: string, text: string][] {
  if (def.scene === "bars") return step.items.map((it) => [`c${it.id}`, String(it.value)]);
  if (def.scene === "tree") return (step.forest ?? []).map((n) => [`n${n.id}`, n.text]);
  const text = (it: Item) => it.text ?? String(it.value);
  if (["array", "merge", "buckets", "monostack"].includes(def.scene)) {
    const lanes = (step.buckets ?? []).flatMap((b) => b.items);
    return [...step.items.filter((it) => !step.hidden?.includes(it.id)), ...lanes].map((it) => [`c${it.id}`, text(it)]);
  }
  if (def.scene === "slots") return step.slots!.cells.flatMap((c): [string, string][] => (c ? [[`c${c.id}`, text(c)]] : []));
  if (def.scene === "list") return (step.list?.nodes ?? []).map((n) => [`n${n.id}`, text(n)]);
  // -2 marks a deleted slot.
  if (def.scene === "hash") return step.hash!.buckets.flatMap((b) => b.map((it): [string, string] => [`c${it.id}`, it.value === -2 ? "\u2715" : text(it)]));
  if (def.scene === "bits-array") return step.bitArray!.bits.map((b, k) => [`b${k}`, String(b)]);
  if (def.scene === "bits") return (step.bits ?? []).flatMap((r, k) => [...r.value.toString(2)].reverse().map((b, place): [string, string] => [`b${k}_${place}`, b]));
  if (def.scene === "hanoi") return (step.pegs ?? []).flat().map((size) => [`d${size}`, String(size)]);
  if (def.scene === "growth") return [];
  if (def.scene === "heap") return step.items.flatMap((it, p): [string, string][] => [[`c${it.id}`, text(it)], ...(p < (step.heap ?? step.items.length) ? [[`n${it.id}`, text(it)] as [string, string]] : [])]);
  if (def.scene === "graph") return step.graph!.nodes.map((v) => [`n${v.id}`, v.text ?? String(v.id)]);
  if (def.scene === "dp") {
    const shut = new Set((step.dp?.blocked ?? []).map(([r, c]) => `${r}_${c}`));
    return (step.dp?.cells ?? []).flatMap((row, r) => row.flatMap((v, c): [string, string][] => (shut.has(`${r}_${c}`) ? [] : [[`k${r}_${c}`, v === null ? "" : v >= 1e6 ? "\u221e" : String(v)]])));
  }
  if (def.scene === "string") return (step.strings?.rows ?? []).flatMap((row, r) => row.cells.map((v, j): [string, string] => [`r${r}_${j}`, v === null ? "" : String(v)]));
  if (def.scene === "timeline") return step.timeline!.bars.map((b) => [`b${b.id}`, `${b.start}\u2013${b.end}`]);
  if (def.scene === "board") return step.board!.cells.flatMap((t, k): [string, string][] => (t ? [[t === "Q" ? `q${k}` : `k${k}`, t]] : []));
  if (def.scene === "recursion") return [...step.items.map((it): [string, string] => [`c${it.id}`, text(it)]), ...(step.tree ?? []).map((q): [string, string] => [`n${q.id}`, q.text]), ...(step.stack ?? []).map((e): [string, string] => [`s${e.id}`, e.text])];
  // The outline shows the lines around the current call; that one is always there.
  if (def.scene === "decision") return [];
  if (def.scene === "plane") return step.plane!.points.map((q) => [`p${q.id}`, ""]);
  if (def.scene === "relations") {
    const r = step.relations!, cells = (t: typeof r.result, k: number) => t.rows.flatMap((row) => row.cells.map((v, j): [string, string] => [`t${k}_${row.id}_${j}`, v === null ? "NULL" : String(v)]));
    return [...r.tables.flatMap(cells), ...cells(r.result, r.tables.length)];
  }
  const g = step.grid!;
  return g.cells.flatMap((v, k): [string, string][] => {
    const at = (p: readonly [number, number] | null | undefined) => !!p && p[0] * g.cols + p[1] === k;
    return v === 1 ? [] : [[`t${k}`, at(g.start) ? "S" : at(g.goal) ? "G" : (g.text[k] ?? (v >= 2 ? String(v) : ""))]];
  });
}

it("covers all 118 topics", () => {
  expect(POSED).toHaveLength(118);
});

describe.each(POSED.map((d) => [d.id, d] as const))("%s", (_, def) => {
  const runs = runsOf(def);
  it("every step's items, labels and strips are in its pose", () => {
    for (const { name, steps } of runs) {
      const scene = sceneIn("en", def, steps);
      steps.forEach((step, k) => {
        const pose = scene.pose(k), where = `${name} step ${k}`;
        for (const [id, text] of expected(def, step)) expect(pose.pieces[id]?.t ?? (def.scene === "timeline" ? pose.tags!.find((g) => g.id === id)?.t : undefined) ?? "", `${where} ${id}`).toBe(text);
        const shown = Object.values(pose.pieces).map((p) => p.t);
        for (const row of [step.aux, step.slots]) for (const c of row?.cells ?? []) if (c) expect(shown, `${where} strip`).toContain(c.text ?? String(c.value));
        for (const n of step.forest ?? []) if (n.note) expect(pose.tags!.some((g) => g.id === `n${n.id}`), `${where} note of ${n.id}`).toBe(true);
        if (def.id !== "quick-sort") for (const p of step.pointers) expect(pose.pins!.map((q) => q.t), where).toContain(p.label);
        // Whatever a label or an edge is tied to exists.
        if (pose.call) expect(pose.pieces[pose.call.at], `${where} callout`).toBeDefined();
        for (const e of pose.edges ?? []) expect(pose.pieces[e.a] && pose.pieces[e.b], `${where} ${e.id}`).toBeDefined();
      });
    }
  });
  if (def.scene === "list")
    it("a value on the front of a node stays clear of its round corners", () => {
      for (const { name, steps } of runs) {
        const scene = sceneIn("en", def, steps);
        steps.forEach((step, k) => {
          for (const n of step.list?.nodes ?? []) {
            const p = scene.pose(k).pieces[`n${n.id}`]!;
            expect((p.w! - p.t!.length * 0.6 * p.fs!) / 2, `${name} step ${k}: ${p.t}`).toBeGreaterThan(0.16);
          }
        });
      }
    });
  it("a pose depends on its step only, not on the way there", () => {
    const steps = def.trace(defaultInput(def)), forth = sceneIn("en", def, steps), back = sceneIn("en", def, steps);
    const n = steps.length;
    const there = steps.map((_, k) => forth.pose(k));
    for (let k = n - 1; k >= 0; k--) expect(back.pose(k)).toEqual(there[k]);
  });
  it("prints no leftover key or placeholder in any language", () => {
    for (const lang of LANGS) {
      const steps = runs[0]!.steps, scene = sceneIn(lang, def, steps);
      const texts = steps.flatMap((_, k) => [scene.pose(k).call?.t, ...(scene.pose(k).tags ?? []).map((g) => g.t)]).filter((t) => t !== undefined);
      for (const t of texts) expect(t).not.toMatch(/learn\.|\{\{|^$/);
    }
  });
  it("every move ends before the next step at every speed", () => {
    for (const { steps } of runs) {
      const scene = sceneIn("en", def, steps);
      for (let k = 1; k < steps.length; k++) {
        const ms = duration(travel(scene.pose(k - 1), scene.pose(k)));
        for (const s of SPEEDS) expect(ms / PACE[s], `step ${k} at ${s}×`).toBeLessThan(DELAY_MS[s]);
      }
    }
  });
});

const duration = (p: Pose) => Math.max(p.mv ?? MOVE_MS, ...Object.values(p.pieces).map((q) => (q.dl ?? 0) + (q.du ?? p.mv ?? MOVE_MS)));

it("the longest possible swap takes 1022, 736, 383 and 184 ms", () => {
  const row = (order: number[]): Pose => ({ pieces: Object.fromEntries(order.map((id, k) => [`c${id}`, { x: k * 1.1, y: 0 }])) });
  const ids = Array.from({ length: 16 }, (_, k) => k), swapped = [15, ...ids.slice(1, 15), 0];
  const ms = duration(travel(row(ids), row(swapped)));
  expect(ms).toBe(920);
  expect(SPEEDS.map((s) => Math.round(ms / PACE[s]))).toEqual([1022, 736, 383, 184]);
  for (const s of SPEEDS) expect(ms / PACE[s]).toBeLessThan(DELAY_MS[s]);
});

describe("moves", () => {
  const def = POSED.find((d) => d.id === "quick-sort")!, steps = def.trace(defaultInput(def)), scene = sceneIn("en", def, steps);
  const boxes = boxesOf(scene.shot), theme = THEMES.paper;
  const swap = steps.findIndex((s, j) => j > 0 && s.items.filter((it, p) => steps[j - 1]!.items[p]!.id !== it.id).length === 2);
  const at = (m: Motion) => new Map([...m.solids].map(([id, s]) => [id, [s.x, s.y, s.z]]));

  it("in a swap one block goes over and the other in front, never through", () => {
    const ways = Object.values(travel(scene.pose(swap - 1), scene.pose(swap)).pieces).filter((p) => p.hop || p.lane);
    expect(ways.map((p) => (p.hop ? "over" : "front")).sort()).toEqual(["front", "over"]);
  });
  it("interrupting, stepping back and jumping go on from what is on screen", () => {
    for (const next of [swap + 1, swap - 1, steps.length - 1]) {
      const m = new Motion();
      m.to(scene.pose(swap - 1), boxes, theme, 0);
      m.to(travel(scene.pose(swap - 1), scene.pose(swap)), boxes, theme);
      m.step(250);
      const seen = at(m);
      m.to(travel(scene.pose(swap), scene.pose(next)), boxes, theme);
      for (const [id, xyz] of seen) at(m).get(id)?.forEach((v, k) => expect(v, `${id} to step ${next}`).toBeCloseTo(xyz[k]!, 6));
      m.step(5000);
      expect(m.busy).toBe(false);
      for (const [id, p] of Object.entries(scene.pose(next).pieces)) expect(m.solids.get(id)!.x).toBeCloseTo(p.x, 6);
    }
  });
});

describe("colours", () => {
  // 4.5:1 for normal text; what stands on a solid is chosen by the renderer (labelColour).
  it.each(THEME_NAMES)("%s: text on every family, faded or not, and in every pointer label", (name) => {
    const theme = THEMES[name];
    for (const f of FAMILIES)
      for (const dim of [0, 1])
        for (const quiet of [false, true]) {
          const s = solidOf("a", { x: 0, y: 0, f, dim, quiet }, theme);
          for (const face of [0, 1] as const) {
            const under = dim ? s.c[face].map((c, k) => c + (theme.bg[k]! - c) * 0.62) : s.c[face];
            expect(contrast(labelColour(s, theme, face), under as typeof theme.bg), `${f} face ${face} dim ${dim} quiet ${quiet}`).toBeGreaterThanOrEqual(4.5);
          }
        }
    for (const [tone, c] of Object.entries(theme.tone)) {
      expect(contrast(theme.onTone, c), `pointer label ${tone}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const bg of [theme.bg, theme.bg2]) for (const [what, c] of [["ink", theme.ink], ["muted", theme.muted]] as const) expect(contrast(c, bg), `${what} on the floor`).toBeGreaterThanOrEqual(4.5);
  });
});
