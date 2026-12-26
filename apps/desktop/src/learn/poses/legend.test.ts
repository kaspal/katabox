// The Colours list says what is really drawn: no colour of a scene is missing, and nothing
// is listed that no run ever shows.
import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import { legendOf, UNLISTED } from "./legend";
import { POSED, runsOf, sceneIn } from "./testing";

describe.each(POSED.map((d) => [d.id, d] as const))("%s", (id, def) => {
  it("lists the colours of its scene, each with a name", () => {
    const drawn = new Set<string>();
    let faded = false;
    for (const { steps } of runsOf(def)) {
      const scene = sceneIn("en", def, steps);
      steps.forEach((_, k) => {
        for (const p of Object.values(scene.pose(k).pieces)) {
          if (p.ghost || p.f === "slab") continue;
          if (p.dim) faded = true;
          else drawn.add(p.f ?? "sand");
        }
      });
    }
    const legend = legendOf(def), listed = new Set<string>(legend.filter((e) => !e.faded).map((e) => e.family));
    const known = new Set<string>(["sand", ...(UNLISTED[id] ?? [])]);
    expect([...drawn].filter((f) => !listed.has(f) && !known.has(f)), "drawn but not listed").toEqual([]);
    expect([...listed].filter((f) => !drawn.has(f)), "listed but never drawn").toEqual([]);
    if (legend.some((e) => e.faded)) expect(faded, "faded pieces").toBe(true);
    for (const e of legend) expect((en.learn.roles as Record<string, string>)[e.name], e.name).toBeTruthy();
    expect(new Set(legend.map((e) => e.name)).size).toBe(legend.length);
  });
});
