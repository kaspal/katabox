import { describe, expect, it } from "vitest";
import { showsTest, splitConstraints, splitExamples } from "./constraints";

describe("splitConstraints", () => {
  it("pulls the constraint items out and keeps the rest", () => {
    const md = "Intro.\n\n### Example 1\n\nx\n\n### Constraints\n\n- 2 ≤ n ≤ 10⁵\n- `target` fits\n  in 32 bits\n\nAfter.";
    const s = splitConstraints(md)!;
    expect(s.heading).toBe("Constraints");
    expect(s.items).toEqual(["2 ≤ n ≤ 10⁵", "`target` fits in 32 bits"]);
    expect(s.before).toContain("### Example 1");
    expect(s.after.trim()).toBe("After.");
  });
  it("reads the Spanish heading and returns null without one", () => {
    expect(splitConstraints("### Restricciones\n\n- a")!.items).toEqual(["a"]);
    expect(splitConstraints("No constraints here.")).toBeNull();
  });
});

describe("splitExamples", () => {
  const md = "Intro.\n\n### Example 1\n\n```\n### Example 9\nnums = [1, 2]\n```\n\n### Example 2\n\nb\n\n### Constraints\n\n- x";
  it("takes the example sections out and loses nothing", () => {
    const s = splitExamples(md)!;
    expect(s.examples.map((e) => [e.n, e.heading])).toEqual([[1, "Example 1"], [2, "Example 2"]]);
    // A heading inside a code fence is code.
    expect(s.examples[0]!.body).toContain("### Example 9");
    expect(s.before.trim()).toBe("Intro.");
    expect(s.after).toBe("### Constraints\n\n- x");
  });
  it("reads the Spanish heading and returns null without one", () => {
    expect(splitExamples("### Ejemplo 1\n\na")!.examples[0]!.body).toBe("a");
    expect(splitExamples("Just text.")).toBeNull();
  });
  it("knows whether a section shows a test's own values", () => {
    expect(showsTest("nums = [1, 2]\n3", { input: { nums: [1, 2] }, output: 3 })).toBe(true);
    expect(showsTest("nums = [1, 2]\n3", { input: { nums: [1, 9] }, output: 3 })).toBe(false);
  });
});
