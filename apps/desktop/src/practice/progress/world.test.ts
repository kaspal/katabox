// The map, for the real catalogue: every topic is a building, its height and colour say its
// state, and no name touches a building or another name, in both content languages and at
// every pane size.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { problemsOf } from "@katabox/stage/canvas";
import type { TopicProgress } from "@/bindings";
import { LOOK, NAME, worldOf as make, wrapName, type Place } from "./world";
import { boxOfPane, PANES } from "./pane";

const worldOf = (...a: Parameters<typeof make>) => make(...a)!;
const learn = path.resolve(process.cwd(), "../../content/learn");
const toml = readFileSync(path.join(learn, "subjects.toml"), "utf8");
const all = (key: string) => [...toml.matchAll(new RegExp(`^${key}\\s*=\\s*"(.*)"`, "gm"))].map((m) => m[1]!);
const topicsOf = (subject: string) => readdirSync(path.join(learn, subject), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const STATES: TopicProgress[] = ["to_come", "watched", "solved", "rusty", "next"];
const places = (lang: "name" | "name_es", state: (k: number) => TopicProgress): Place[] => {
  let k = 0;
  return all("id").map((id, i) => {
    const topics = topicsOf(id).map((topic) => ({ id: topic, state: state(k++) }));
    return { id, name: all(lang)[i]!, count: `${topics.filter((t) => t.state !== "to_come").length}/${topics.length}`, topics };
  });
};

describe("the map", () => {
  it("has 14 places and a building for each of the 118 topics", () => {
    const { scene } = worldOf(places("name", () => "to_come"), { w: 1000, h: 620, pad: [40, 30, 90, 200] }, null, null);
    const ids = Object.keys(scene.pose(0).pieces);
    expect(ids.filter((x) => x.startsWith("place-"))).toHaveLength(14);
    expect(ids.filter((x) => x.startsWith("topic-"))).toHaveLength(118);
  });

  it("the better known, the higher; every state has its own colour", () => {
    const h = (["to_come", "watched", "rusty", "solved"] as const).map((s) => LOOK[s].h);
    expect([...h].sort((a, b) => a - b)).toEqual(h);
    expect(new Set(STATES.map((s) => LOOK[s].family)).size).toBe(STATES.length);
  });

  it.each(["name", "name_es"] as const)("nothing touches at any size (%s)", (lang) => {
    for (const state of [() => "to_come", () => "solved", (k: number) => STATES[k % 5]!] as ((k: number) => TopicProgress)[]) {
      const world = places(lang, state);
      for (const [w, h] of PANES) {
        const { view } = boxOfPane(w, h);
        const { scene, spots } = worldOf(world, view, null, null);
        expect(problemsOf(scene.pose(0), scene.shot, view, "iso"), `${w}x${h}`).toEqual([]);
        spots.forEach((a, i) => {
          expect(a.x >= -1 && a.y >= -1 && a.x + a.w <= w + 1 && a.y + a.h <= h + 1, `${world[i]!.name} inside ${w}x${h}`).toBe(true);
          expect(Math.min(a.w, a.h), `${world[i]!.name} large enough to press at ${w}x${h}`).toBeGreaterThanOrEqual(32);
          for (const b of spots.slice(i + 1)) expect(a.x + a.w <= b.x + 1 || b.x + b.w <= a.x + 1 || a.y + a.h <= b.y + 1 || b.y + b.h <= a.y + 1, `${world[i]!.name} apart at ${w}x${h}`).toBe(true);
        });
      }
    }
  });

  it("at one place the whole place is in view, without names", () => {
    const world = places("name", (k) => STATES[k % 5]!);
    for (const [w, h] of PANES)
      for (const p of world) {
        const { view } = boxOfPane(w, h);
        const { scene, spots } = worldOf(world, view, p.id, { topic: p.topics[0]!.id, text: "You are here" });
        expect(scene.pose(0).tags).toEqual([]);
        const s = spots[world.indexOf(p)]!;
        expect(s.x >= -1 && s.y >= -1 && s.x + s.w <= w + 1 && s.y + s.h <= h + 1, `${p.name} at ${w}x${h}`).toBe(true);
        // The label belongs to this place; one over another place would lie at the edge.
        expect(scene.pose(0).call?.at).toBe(`topic-${p.topics[0]!.id}`);
        const other = world.find((q) => q !== p)!;
        expect(worldOf(world, view, p.id, { topic: other.topics[0]!.id, text: "x" }).scene.pose(0).call).toBeNull();
      }
  });

  it("wraps a name with its count", () => {
    expect(wrapName("Math and geometry", "0/7", 400)).toEqual(["Math and geometry 0/7"]);
    expect(wrapName("Math and geometry", "0/7", 13 * 0.62 * NAME)).toEqual(["Math and", "geometry 0/7"]);
  });
});
