// F6: a quiz question's optional `step` names a frame of the topic's default trace; it must
// exist (content check, like cases.test.ts).
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { TRACERS } from "./tracers";

const root = path.resolve(process.cwd(), "../../content/learn");
const defaultOf = (toml: string): number[] => {
  const m = /^default = \[([^\]]*)\]/m.exec(toml);
  return m ? m[1]!.split(",").map((x) => Number(x.trim())).filter((x) => !Number.isNaN(x)) : [];
};

describe("quiz frames", () => {
  const withSteps: string[] = [];
  for (const subject of readdirSync(root)) {
    const dir = path.join(root, subject);
    if (!existsSync(dir) || subject.endsWith(".toml")) continue;
    for (const topic of readdirSync(dir)) {
      const quizFile = path.join(dir, topic, "quiz.json");
      if (!existsSync(quizFile)) continue;
      const quiz = JSON.parse(readFileSync(quizFile, "utf8")) as { step?: number }[];
      if (quiz.some((q) => q.step !== undefined)) withSteps.push(`${subject}/${topic}`);
      it.skipIf(!quiz.some((q) => q.step !== undefined))(`${topic}: every quiz step is a frame of the default trace`, () => {
        const def = TRACERS[topic]!;
        const input = defaultOf(readFileSync(path.join(dir, topic, "topic.toml"), "utf8"));
        const steps = def.trace(input);
        for (const q of quiz) if (q.step !== undefined) expect(q.step).toBeLessThan(steps.length);
      });
    }
  }
  it("Foundations and Searching name frames", () => {
    expect(withSteps.filter((t) => t.startsWith("foundations/")).length).toBeGreaterThan(0);
    expect(withSteps.filter((t) => t.startsWith("searching/")).length).toBeGreaterThan(0);
  });
});
