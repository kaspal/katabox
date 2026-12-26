// The Colours list says what is really drawn: no colour of a scene is missing, and nothing
// is listed that no run ever shows.
import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import { encodeGraph } from "../engine/graph";
import { legendOf, UNLISTED } from "./legend";
import { POSED, runsOf, sceneIn } from "./testing";

/** The family each line colour belongs to. */
const TONES = { i: "green", j: "orange", p: "violet", n: "yellow", muted: "slate" } as const;

describe.each(POSED.map((d) => [d.id, d] as const))("%s", (id, def) => {
  it("lists the colours of its scene, each with a name", () => {
    const drawn = new Set<string>();
    const lined = new Set<string>(), dashed = new Set<string>();
    let faded = false;
    // The fourth colour of the parts needs a graph in five pieces, which no preset is.
    const more = id === "connected-components" ? [{ name: "five parts", steps: def.trace(encodeGraph(6, false, [[0, 1]])) }] : [];
    for (const { steps } of [...runsOf(def), ...more]) {
      const scene = sceneIn("en", def, steps);
      steps.forEach((_, k) => {
        const pose = scene.pose(k);
        for (const e of pose.edges ?? []) (e.dash ? dashed : lined).add(e.f ?? "slate");
        for (const l of pose.lines ?? []) if (l.c in TONES) (l.dash ? dashed : lined).add(TONES[l.c as keyof typeof TONES]);
        for (const p of Object.values(pose.pieces)) {
          if (p.ghost || p.f === "slab") continue;
          if (p.dim) faded = true;
          else drawn.add(p.f ?? "sand");
        }
      });
    }
    const legend = legendOf(def), listed = new Set<string>(legend.filter((e) => !e.faded && !e.line).map((e) => e.family));
    const known = new Set<string>(["sand", ...(UNLISTED[id] ?? [])]);
    expect([...drawn].filter((f) => !listed.has(f) && !known.has(f)), "drawn but not listed").toEqual([]);
    expect([...listed].filter((f) => !drawn.has(f)), "listed but never drawn").toEqual([]);
    for (const e of legend.filter((q) => q.line)) {
      expect(e.line === "dashed" ? dashed : lined, `${e.name}: ${e.line} line`).toContain(e.family);
      if (e.family !== "slate") expect(drawn, `${e.name} is a block too`).not.toContain(e.family);
    }
    if (legend.some((e) => e.faded)) expect(faded, "faded pieces").toBe(true);
    for (const e of legend) expect((en.learn.roles as Record<string, string>)[e.name], e.name).toBeTruthy();
    expect(new Set(legend.map((e) => e.name)).size).toBe(legend.length);
  });
});
