// Visualize as a bottom tab (Stage K5): before Run it shows the pattern's lesson and "Run to
// see your code"; after a failing Run it offers to trace that test with the ordinary debugger.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Failure } from "@/bindings";
import type { Debugger } from "@/workspace/debug/useDebugger";
import { VisualizeBottom } from "./VisualizeBottom";
import { excerpt } from "@/pages/QuickLook";
import { PrefsProvider } from "@/lib/prefs";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const dbg = { view: null } as unknown as Debugger;
const wrap = (ui: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PrefsProvider initial={{ theme: "paper", lang: "en" }}>{ui}</PrefsProvider>
    </QueryClientProvider>,
  );

describe("VisualizeBottom", () => {
  it("before Run: says to run, nothing executes", async () => {
    const onTrace = vi.fn();
    wrap(<VisualizeBottom dbg={dbg} problem="two-sum" params={[]} pattern="arrays-hashing" failure={null} judged={false} disabledReason={null} onTrace={onTrace} />);
    expect(await screen.findByText("Run to see your code.")).toBeInTheDocument();
    expect(onTrace).not.toHaveBeenCalled();
  });

  it("after a failing Run: traces that test with the debugger", async () => {
    const onTrace = vi.fn();
    const failure = { kind: "public", index: 2, verdict: "wrong_answer", input: { nums: [1, 2], target: 3 }, expected: [0, 1], actual: [], message: null, stdout: "" } as unknown as Failure;
    wrap(<VisualizeBottom dbg={dbg} problem="two-sum" params={["nums", "target"]} pattern={null} failure={failure} judged disabledReason={null} onTrace={onTrace} />);
    await userEvent.click(screen.getByTestId("visualize-trace"));
    expect(onTrace).toHaveBeenCalledWith({ nums: [1, 2], target: 3 }, expect.stringContaining("2"));
  });
});

describe("VisualizeBottom: the reference before Run (D2)", () => {
  it("offers the reference on Example 1 only as a button", async () => {
    const onReference = vi.fn();
    wrap(
      <VisualizeBottom
        dbg={{ ...dbg, busy: false, error: null } as unknown as Debugger}
        problem="two-sum"
        params={[]}
        pattern={null}
        failure={null}
        judged={false}
        disabledReason={null}
        onTrace={vi.fn()}
        example={{ input: { nums: [4, 11], target: 15 }, label: "Example 1" }}
        onReference={onReference}
      />,
    );
    expect(onReference).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "See the reference on Example 1" }));
    expect(onReference).toHaveBeenCalledWith({ nums: [4, 11], target: 15 }, "Example 1");
  });

  it("keeps the lesson fallback when the language has no reference", async () => {
    wrap(
      <VisualizeBottom
        dbg={{ ...dbg, busy: false, error: { code: "reference_unavailable", message: "x" } } as unknown as Debugger}
        problem="p"
        params={[]}
        pattern={null}
        failure={null}
        judged={false}
        disabledReason={null}
        onTrace={vi.fn()}
        example={{ input: {}, label: "Example 1" }}
        onReference={vi.fn()}
      />,
    );
    expect(await screen.findByText(/no reference solution in this language/)).toBeInTheDocument();
    expect(screen.queryByTestId("visualize-see-reference")).toBeNull();
    expect(screen.getByText("Run to see your code.")).toBeInTheDocument();
  });
});

describe("VisualizeBottom: first divergence (D3)", () => {
  it("compares your stops with the reference's and outlines the first difference", async () => {
    const failure = { kind: "public", index: 1, verdict: "wrong_answer", input: { n: 3 }, expected: 6, actual: 5, message: null, stdout: "" } as unknown as Failure;
    const onCompare = vi.fn(async () => ({
      mine: { stops: [{ line: 2, vars: { n: "3", acc: "0" } }, { line: 2, vars: { n: "2", acc: "3" } }], returned: "5" },
      reference: { stops: [{ line: 4, vars: { n: "3", acc: "0" } }, { line: 4, vars: { n: "2", acc: "4" } }], returned: "6" },
    }));
    wrap(<VisualizeBottom dbg={dbg} problem="p" params={["n"]} pattern={null} failure={failure} judged disabledReason={null} onTrace={vi.fn()} onCompare={onCompare} />);
    await userEvent.click(screen.getByTestId("visualize-compare"));
    expect(onCompare).toHaveBeenCalledWith({ n: 3 });
    expect(await screen.findByText("First difference: acc at stop 2.")).toBeInTheDocument();
    expect(screen.getByTestId("divergence-mine").querySelector("[data-diff]")).toHaveTextContent("3");
    expect(screen.getByTestId("divergence-reference").querySelector("[data-diff]")).toHaveTextContent("4");
  });
});

describe("quick look excerpt", () => {
  it("takes the first paragraph as plain text", () => {
    expect(excerpt("A shop's `ledger` has **lines**.\n\n### Example 1\n\nx")).toBe("A shop's ledger has lines.");
    expect(excerpt("word ".repeat(100), 20).endsWith("…")).toBe(true);
  });
});
