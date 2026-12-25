// What a step shows must agree with what it says: marks, counters, variables and notes of
// single tracers, each one wrong at some point (found by the mobile build, 2026-12-25).
import { describe, expect, it } from "vitest";
import i18n, { initI18n } from "@/i18n";
import { caseInputs } from "../engine/cases";
import { noteText } from "../engine/notes";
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

describe("marks", () => {
  const cells = (roles: Record<number, string> | undefined, role: string) =>
    Object.entries(roles ?? {})
      .filter(([, r]) => r === role)
      .map(([k]) => Number(k));
  const upTo = (k: number) => Array.from({ length: k }, (_, j) => j);

  it("kmp marks the matched letters of the table phase, and the box a jump was read from", () => {
    for (const steps of everyRun("kmp")) {
      let k = 0; // letters matched before this step
      for (const s of steps) {
        const [, pattern, failure] = s.strings!.rows;
        const fail = failure!.cells as (number | null)[];
        const lit = cells(failure!.roles, "compare");
        if (s.marker === "border" || s.marker === "fall") expect(cells(pattern!.roles, "compare")).toEqual(upTo(s.vars.k as number));
        if (s.marker === "border") expect(failure!.roles).toEqual({ [s.vars.i as number]: "key" });
        if (s.marker === "fall") {
          expect(lit).toEqual([k - 1]);
          expect(fail[k - 1]).toBe(s.vars.k);
        }
        if (s.marker === "skip") expect(fail[lit[0]!]).toBe(s.vars.k);
        if (s.marker !== null) k = s.vars.k as number;
      }
    }
  });

  it("rabin-karp ends with every match marked, the last window included", () => {
    for (const steps of everyRun("rabin-karp")) {
      const last = steps.at(-1)!;
      const [text, pattern] = last.strings!.rows;
      const covered = new Set((last.result ?? []).slice(2).flatMap((h) => pattern!.cells.map((_, j) => h + j)));
      expect(text!.roles).toEqual(Object.fromEntries([...covered].map((c) => [c, "sorted"])));
    }
  });

  it("trie paints a prefix as a word only when it is one", () => {
    for (const steps of everyRun("trie")) {
      const s = steps.at(-1)!;
      const role = s.forest!.find((n) => n.role && n.role !== "out")?.role;
      if (s.narration.key === "trie.count_only") expect(role).toBe("key");
      if (s.narration.key === "trie.count_word") expect(role).toBe("sorted");
    }
  });

  it("lower and upper bound: pins and variables agree, and a pin past the end says so", () => {
    let past = 0;
    for (const steps of everyRun("lower-upper-bound")) {
      const n = steps[0]!.items.length;
      for (const s of steps) {
        for (const p of s.pointers) {
          const [name, at = String(p.at)] = p.label.split("=");
          if (p.label.includes("=")) {
            past++;
            expect(p.at).toBe(n - 1);
            expect(at).toBe(String(n));
          }
          if (name !== "upper") expect(s.vars[name!]).toBe(Number(at));
        }
      }
    }
    expect(past).toBeGreaterThan(0);
  });

  it("fenwick notes count positions from 0, like the array row", () => {
    const notes = def("fenwick-tree").trace(caseInputs(def("fenwick-tree"))[0]!.input)[0]!.forest!.map((n) => n.note);
    expect(notes.slice(0, 7)).toEqual([undefined, "[0]", "[0-1]", "[2]", "[0-3]", "[4]", "[4-5]"]);
  });

  it("word-break shows no answer for a position before it is known", () => {
    for (const s of everyRun("word-break").flat()) {
      const end = s.vars.end as number | null;
      if (end === null) continue;
      const shown = s.dp!.cells[0]![end];
      expect(shown).toBe(s.narration.key === "word-break.end" ? null : s.narration.key === "word-break.fits" ? 1 : 0);
    }
  });
});

describe("notes with a word are translated", () => {
  it.each([
    ["topological-sort", { en: "in 0", es: "ent. 0", "pt-BR": "ent. 0" }],
    ["eulerian-path", { en: "deg ", es: "grado ", "pt-BR": "grau " }],
  ] as const)("%s", (id, want) => {
    const notes = everyRun(id)[0]![0]!.graph!.nodes.map((v) => v.note!);
    for (const lang of ["en", "es", "pt-BR"] as const) expect(notes.map((n) => noteText(i18n.getFixedT(lang), n)).join(" ")).toContain(want[lang]);
  });
});

describe("counters", () => {
  it("bloom-filter counts bits that turn on, not writes", () => {
    for (const s of everyRun("bloom-filter").flat()) expect(s.counters.writes).toBe(s.vars.bitsSet);
  });

  it("b-tree-insert counts each value once", () => {
    for (const c of caseInputs(def("b-tree-insert"))) expect(def("b-tree-insert").trace(c.input).at(-1)!.counters.writes).toBe(c.input.length);
  });

  it("bipartite-check counts every node with a side", () => {
    for (const s of everyRun("bipartite-check").flat()) expect(s.counters.writes).toBe(s.graph!.nodes.filter((v) => v.note).length);
  });

  it("manacher counts the comparisons that fail too", () => {
    // |a|b|: from the bars and letters, inside the text: s1 (0,2); s2 (1,3) fails; s3 (2,4).
    const input = caseInputs(def("manacher"))[0]!.input;
    const steps = def("manacher").trace(input);
    const s = steps[0]!.strings!.rows[0]!.cells;
    let count = 0;
    const radius: number[] = [];
    let center = 0;
    let right = 0;
    for (let i = 0; i < s.length; i++) {
      let r = i < right ? Math.min(right - i, radius[2 * center - i]!) : 0;
      for (; i - r - 1 >= 0 && i + r + 1 < s.length; r++) {
        count++;
        if (s[i - r - 1] !== s[i + r + 1]) break;
      }
      radius.push(r);
      if (i + r > right) [center, right] = [i, i + r];
    }
    expect(steps.at(-1)!.counters.comparisons).toBe(count);
  });

  it("fractional-knapsack names an item by what the picture shows", () => {
    for (const s of everyRun("fractional-knapsack").flat()) expect(s.narration.params ?? {}).not.toHaveProperty("k");
  });

  it("recursive-cte ends with the rounds it ran, and the colours do not move", () => {
    for (const steps of everyRun("recursive-cte")) {
      for (const s of steps) expect(s.vars.round).toBe(s.counters.moves);
      expect(steps.at(-1)!.relations!.result.rows.some((r) => r.role === "compare")).toBe(false);
    }
  });
});
