import { describe, expect, it } from "vitest";
import { entryLine } from "./entry";

describe("entryLine", () => {
  it("finds the line after the solution's declaration in each language", () => {
    expect(entryLine("class ListNode:\n    pass\n\ndef two_sum(nums, t):\n    seen = {}\n", "two_sum")).toBe(5);
    expect(entryLine("export function twoSum(nums: number[], t: number): number[] {\n  const m = new Map();\n}", "two_sum")).toBe(2);
    expect(entryLine("<?php\nfunction twoSum($a, $t) {\n  return [];\n}", "two_sum")).toBe(3);
    expect(entryLine("pub fn two_sum(a: Vec<i32>) -> Vec<i32> {\n    vec![]\n}", "two_sum")).toBe(2);
  });
  it("falls back to the first function, else null", () => {
    expect(entryLine("def helper():\n    pass\n", "other")).toBe(2);
    expect(entryLine("x = 1", "two_sum")).toBeNull();
  });
});
