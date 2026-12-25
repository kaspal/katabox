// Every guided lesson against its tracer (ADR 0050, docs/lesson-format.md): the anchors name
// steps, the inputs are accepted, every number is on screen or explained in `facts`, no
// stretch is long, and no two lessons share a sentence.
import { describe, expect, it } from "vitest";
import { initI18n } from "@/i18n";
import { TRACERS } from "../tracers";
import { lessonProblems, localize, numbersIn } from "./check";
import { lessonFiles } from "./files";
import { frameMs, resolve, stretchesOf } from "./play";

initI18n("en");
const LESSONS = lessonFiles();
const shared = new Map<string, string>();

describe("guided lessons", () => {
  it("every topic has one", () => {
    expect(LESSONS.map((l) => l.topic).sort()).toEqual(Object.keys(TRACERS).sort());
  });

  it.each(LESSONS)("$topic", ({ topic, file }) => {
    expect(lessonProblems(file, TRACERS[topic]!, shared)).toEqual([]);
  });

  it("numbers in formulas are not claims", () => {
    expect(numbersIn("O(2 log n) with n² pairs, a1, 2n: 1,000 values, −3 and 0.5.")).toEqual([1000, -3, 0.5]);
  });
});

describe("stretches", () => {
  const def = TRACERS["quick-sort"]!;
  const quick = localize(LESSONS.find((l) => l.topic === "quick-sort")!.file, "en");
  const steps = def.trace([3, 1, 2]);
  const names = steps.map((s) => s.narration.key.split(".")[1]!);
  const at = (keys: string[], nth = 1, offset = 0) => resolve({ keys, nth, offset }, steps);

  it("anchors count from the start, from the end, and with an offset", () => {
    const key = names[1]!;
    expect(at([key])).toBe(1);
    expect(at([key], -1)).toBe(names.lastIndexOf(key));
    expect(at([key], 1, -1)).toBe(0);
    expect(at([key], 1, -2)).toBeNull();
    expect(at([key], 99)).toBeNull();
    expect(at(["nope"])).toBeNull();
    expect(at(["nope", names[0]!])).toBe(0);
  });

  it("steps with one input share a run, and a question waits on the picture before", () => {
    const list = stretchesOf(quick, def)!;
    expect(list[0]!.run).toBe(list[1]!.run);
    const q = quick.steps.findIndex((s) => s.question);
    expect(list[q]!.before).toBe(Math.max(0, list[q]!.frames[0]! - 1));
    expect(stretchesOf({ steps: [{ ...quick.steps[0]!, from: { keys: ["nope"], nth: 1, offset: 0 } }] }, def)).toBeNull();
  });

  it("long stretches go faster", () => {
    expect([1, 10, 20, 40].map(frameMs)).toEqual([1300, 1000, 760, 600]);
  });
});
