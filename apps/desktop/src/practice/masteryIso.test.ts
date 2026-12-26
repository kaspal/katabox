// The mastery map in Iso: the numbers it shows are the subjects' own, a tower has one cube per
// topic watched, and every name and count can be read.
import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { layoutFaults } from "@/learn/poses/testing";
import { MASTERY_PAD, masteryScene } from "./MasteryIso";

const toml = readFileSync(path.resolve(process.cwd(), "../../content/learn/subjects.toml"), "utf8");
const names = (key: string) => [...toml.matchAll(new RegExp(`^${key}\\s*=\\s*"(.*)"`, "gm"))].map((m) => m[1]!);

it.each(["name", "name_es"])("names, counts and towers are the subjects' (%s)", (key) => {
  const all = names(key);
  expect(all.length).toBeGreaterThan(12);
  for (const share of [0, 0.4, 1]) {
    const blocks = all.map((name, k) => ({ id: `s${k}`, name, total: 4 + k, done: Math.round((4 + k) * share) }));
    const scene = masteryScene(blocks), { pieces, tags } = scene.pose(0);
    blocks.forEach((b, k) => {
      expect(tags![k]!.t).toBe(`${b.name.split(" ")[0]}\n${b.done}/${b.total}`);
      expect(Object.keys(pieces).filter((id) => id.startsWith(`m-${b.id}-`)), b.name).toHaveLength(Math.min(b.done, 12));
    });
    for (const w of [560, 900]) expect(layoutFaults(scene, 1, { w, h: 420, pad: MASTERY_PAD }), `${w} px, ${share}`).toEqual([]);
  }
});
