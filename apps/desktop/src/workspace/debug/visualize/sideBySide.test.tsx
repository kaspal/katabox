// B1: the side-by-side trace — collecting both sides, and the view with one scrubber.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import type { StopInfo } from "@/bindings";
import { PrefsProvider } from "@/lib/prefs";
import { useFakeApi } from "@/test/mockApi";
import { SideBySide } from "./SideBySide";
import { SIDE_STOPS, traceSideBySide, type SideTrace } from "./sideTrace";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const fake = useFakeApi();

const info = (vars: Record<string, string>): StopInfo => ({
  step: 0,
  stack: [],
  frame: 0,
  locals: Object.entries(vars).map(([name, value]) => ({ name, type: "int", value, children: 0 })),
  globals: [],
  expanded: [],
  evals: [],
  snapshot: null,
});
const side = (lines: [number, Record<string, string>][], returned: string): SideTrace => ({
  stops: lines.map(([line, vars]) => ({ line, vars, info: info(vars) })),
  returned,
  truncated: false,
  failed: null,
});

describe("traceSideBySide", () => {
  it("steps both sides line by line, keeps the reference's session rules, and fetches its code", async () => {
    const r = await traceSideBySide({
      problem: "two-sum",
      language: "python",
      code: "def two_sum(nums, target):\n    pass\n",
      input: { nums: [2, 7, 11, 15], target: 9 },
      params: ["nums", "target"],
      entryLine: 2,
    });
    const api = fake().api;
    expect(r.mine.stops.length).toBeGreaterThan(1);
    expect(r.mine.stops.length).toBeLessThanOrEqual(SIDE_STOPS);
    expect(r.reference.stops.length).toBeGreaterThan(1);
    expect(r.referenceCode).toContain("def two_sum");
    // Line by line, never the console; the reference asks for no watches.
    expect(vi.mocked(api.debugAction).mock.calls.every(([, a]) => a === "step_into" || a === "continue")).toBe(true);
    expect(api.debugEvaluate).not.toHaveBeenCalled();
    expect(vi.mocked(api.debugInspect).mock.calls.every(([, i]) => i.watches.length === 0)).toBe(true);
    expect(api.debugEnd).toHaveBeenCalled();
  });
});

describe("SideBySide", () => {
  const nums = "[2, 7, 11, 15]";
  const mine = side(
    [
      [2, { nums }],
      [3, { nums, i: "0" }],
      [4, { nums, i: "0", j: "1" }],
      [3, { nums, i: "1", j: "3" }],
    ],
    "[]",
  );
  const reference = side(
    [
      [2, { nums }],
      [3, { nums, k: "0" }],
      [3, { nums, k: "1" }],
    ],
    "[0, 1]",
  );
  const wrap = () =>
    render(
      <PrefsProvider initial={{ theme: "paper", lang: "en" }}>
        <SideBySide
          mine={mine}
          reference={reference}
          code={"def two_sum(nums, target):\n    for i in range(len(nums)):\n        for j in range(i + 1, len(nums)):\n            pass\n    return []"}
          referenceCode={"def two_sum(nums, target):\n    seen = {}\n    for k, n in enumerate(nums):\n        pass"}
          arrays={{ nums: 4 }}
        />
      </PrefsProvider>,
    );

  it("shows both traces, labelled, aligned by the loop indexes, with one scrubber", () => {
    wrap();
    expect(screen.getByTestId("side-by-side-aligned")).toHaveTextContent("Aligned by i and k over nums");
    expect(screen.getByTestId("side-reference")).toHaveTextContent("Reference solution");
    const current = (id: string) => screen.getByTestId(id).querySelector("[data-current]")?.textContent;
    expect(current("side-mine")).toContain("for i in range");
    expect(current("side-reference")).toContain("seen = {}");
    // The last position: both sides at their last step, with what each returned.
    const scrubber = screen.getByTestId("side-by-side-scrubber");
    fireEvent.change(scrubber, { target: { value: scrubber.getAttribute("max") } });
    expect(screen.getByTestId("side-mine-returned")).toHaveTextContent("returned []");
    expect(screen.getByTestId("side-reference-returned")).toHaveTextContent("returned [0, 1]");
    // Stepping back moves both strips.
    fireEvent.click(screen.getByRole("button", { name: "Previous step" }));
    expect(screen.getByTestId("side-mine")).toHaveTextContent(/Step [1-4] of 4/);
  });

  it("is proportional (and says so) when no index is shared", () => {
    render(
      <PrefsProvider initial={{ theme: "paper", lang: "en" }}>
        <SideBySide mine={side([[1, { s: "'a'" }]], "1")} reference={side([[1, { t: "'b'" }], [2, { t: "'c'" }]], "2")} code="x" referenceCode="y" arrays={{}} />
      </PrefsProvider>,
    );
    expect(screen.getByTestId("side-by-side")).toHaveAttribute("data-mode", "proportional");
    expect(screen.getByTestId("side-by-side-aligned")).toHaveTextContent("Aligned by progress");
  });
});
