import { describe, expect, it } from "vitest";
import { splitConstraints } from "./constraints";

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
