// Explain my code, Explain a selection, "Show in the debugger" and Explain the editorial
// (ADR 0045, AI-3), on the scripted fake provider. Nothing here reaches a network.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { makeReport } from "@/test/fakeApi";
import { AI_ON } from "@/test/fakeAi";
import { editorialParts, editorialQuestion, MAX_QUESTION } from "@/tutor/EditorialAsk";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const DRAFT = [
  "def two_sum(nums, target):",
  "    seen = {}",
  "    for i, n in enumerate(nums):",
  "        need = target - n",
  "        if need in seen:",
  "            return [seen[need], i]",
  "        seen[n] = i",
  "    return []",
  "",
].join("\n");

const on = { config: { ...AI_ON, preview_skip: true } };

async function open(extra: Parameters<typeof setFakeApi>[0] = {}) {
  const fake = setFakeApi({ lastLanguage: "python", drafts: { "two-sum:python": DRAFT }, ai: on, ...extra });
  const r = renderApp("/problems/two-sum");
  await screen.findByRole("heading", { name: "Two Sum" });
  const host = await screen.findByTestId("code-editor");
  await waitFor(() => expect(host.querySelector(".cm-editor")).not.toBeNull());
  const view = EditorView.findFromDOM(host.querySelector(".cm-editor") as HTMLElement)!;
  await waitFor(() => expect(view.state.doc.toString()).toBe(DRAFT));
  return { ...r, fake, view };
}

const highlighted = () => [...document.querySelectorAll(".cm-tutor-line")].length;

describe("Explain my code", () => {
  useFakeApi();

  it("shows an overview and steps; stepping moves the highlighted lines", async () => {
    const { user, fake } = await open();
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    await user.click(await screen.findByTestId("tutor-pick-explain"));
    await user.click(await screen.findByTestId("tutor-explain-ask"));
    const answer = await screen.findByTestId("tutor-explain-answer");
    expect(answer).toHaveTextContent("looks up each number's partner");
    const steps = within(answer).getByRole("list", { name: "Steps" });
    const items = within(steps).getAllByRole("button");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveAttribute("aria-current", "step");
    expect(screen.getByTestId("tutor-explain-at")).toHaveTextContent("Step 1 of 4");
    await waitFor(() => expect(highlighted()).toBe(1));

    await user.click(within(answer).getByRole("button", { name: "Next step" }));
    expect(screen.getByTestId("tutor-explain-at")).toHaveTextContent("Step 2 of 4");
    await user.click(items[2]);
    expect(items[2]).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(highlighted()).toBe(2));
    expect(within(answer).getByRole("button", { name: "Show lines 6–7 in the editor" })).toBeInTheDocument();
    expect(within(answer).getByRole("button", { name: "Previous step" })).toBeEnabled();
    // No debugger session: no jump.
    expect(screen.queryByTestId("tutor-explain-debugger")).toBeNull();
    expect(fake.ai.calls[0].request).toMatchObject({ feature: "explain", selection: null, question: null });
  });

  it("explains only the selected lines, as one step", async () => {
    const { user, fake, view } = await open();
    await user.click(await screen.findByRole("tab", { name: "Tutor" }));
    const sel = await screen.findByTestId("tutor-explain-selection");
    expect(sel).toBeDisabled();
    expect(sel).toHaveTextContent("Explain a selection");
    act(() => view.dispatch({ selection: { anchor: view.state.doc.line(2).from, head: view.state.doc.line(4).from } }));
    // Ending at the start of line 4 doesn't take line 4.
    await waitFor(() => expect(screen.getByTestId("tutor-explain-selection")).toHaveTextContent("Explain lines 2–3"));
    await user.click(screen.getByTestId("tutor-pick-explain"));
    await user.click(screen.getByTestId("tutor-explain-selection"));
    const answer = await screen.findByTestId("tutor-explain-answer");
    expect(screen.getByTestId("tutor-explain-at")).toHaveTextContent("Step 1 of 1");
    expect(within(answer).getByRole("button", { name: "Show lines 2–3 in the editor" })).toBeInTheDocument();
    expect(fake.ai.calls[0].request.selection).toEqual({ from: 2, to: 3 });

    // "Ask again" repeats the selection request.
    await user.click(within(answer).getByRole("button", { name: "Ask again" }));
    await waitFor(() => expect(fake.ai.calls).toHaveLength(2));
    expect(fake.ai.calls[1]).toMatchObject({ force: true, request: { selection: { from: 2, to: 3 } } });
  });

  it("with a debugger session, goes to the first stop inside a step's lines", async () => {
    const { user, fake } = await open();
    const card = (await screen.findByText("Example 1")).closest("section")!;
    await user.click(within(card).getByRole("button", { name: "Debug this case" }));
    await screen.findByTestId("debug-panel");
    await user.click(screen.getByRole("tab", { name: "Tutor" }));
    await user.click(await screen.findByTestId("tutor-pick-explain"));
    await user.click(await screen.findByTestId("tutor-explain-ask"));
    const answer = await screen.findByTestId("tutor-explain-answer");
    const items = within(within(answer).getByRole("list", { name: "Steps" })).getAllByRole("button");

    await user.click(items[2]);
    await user.click(screen.getByTestId("tutor-explain-debugger"));
    expect(await screen.findByTestId("tutor-explain-jump")).toHaveAttribute("data-jump", "shown");
    expect(fake.api.debugSetBreakpoints).toHaveBeenNthCalledWith(1, expect.any(Number), [6, 7]);
    expect(fake.api.debugAction).toHaveBeenCalledWith(expect.any(Number), "restart");
    // The user's breakpoints (none) are back.
    expect(fake.api.debugSetBreakpoints).toHaveBeenLastCalledWith(expect.any(Number), []);

    await user.click(items[3]);
    expect(screen.queryByTestId("tutor-explain-jump")).toBeNull();
    await user.click(screen.getByTestId("tutor-explain-debugger"));
    expect(await screen.findByTestId("tutor-explain-jump")).toHaveAttribute("data-jump", "missed");
    expect(screen.getByTestId("tutor-explain-jump")).toHaveTextContent("don't run on the debugger's test");
  });
});

describe("Explain the editorial", () => {
  useFakeApi();

  const accepted = (fake: ReturnType<typeof setFakeApi>) =>
    fake.submissions.push({
      id: 99,
      problem_id: "two-sum",
      language: "python",
      verdict: "accepted",
      time_us: 1,
      memory_kb: 1,
      created_at: Date.now(),
      code: DRAFT,
      report: makeReport("accepted"),
    });

  it("is not offered while the editorial is locked", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("tab", { name: "Editorial" }));
    await screen.findByTestId("editorial-locked");
    expect(screen.queryByTestId("tutor-explain_editorial")).toBeNull();
  });

  it("is not offered with the tutor off", async () => {
    const fake = setFakeApi({ lastLanguage: "python", drafts: { "two-sum:python": DRAFT } });
    accepted(fake);
    const r = renderApp("/problems/two-sum");
    await screen.findByRole("heading", { name: "Two Sum" });
    await r.user.click(screen.getByRole("tab", { name: "Editorial" }));
    await screen.findByTestId("editorial-unlocked");
    expect(screen.queryByTestId("tutor-explain_editorial")).toBeNull();
  });

  it("answers a question about the unlocked editorial, with code", async () => {
    const fake = setFakeApi({ lastLanguage: "python", drafts: { "two-sum:python": DRAFT }, ai: on });
    accepted(fake);
    const r = renderApp("/problems/two-sum");
    await screen.findByRole("heading", { name: "Two Sum" });
    await r.user.click(screen.getByRole("tab", { name: "Editorial" }));
    const card = await screen.findByTestId("tutor-explain_editorial");
    const ask = within(card).getByTestId("tutor-explain_editorial-ask");
    expect(ask).toBeDisabled();
    await r.user.type(within(card).getByLabelText("Your question"), "Why a map?");
    await r.user.click(ask);
    const answer = await within(card).findByTestId("tutor-explain_editorial-answer");
    expect(answer.querySelector("pre code")).toHaveTextContent("if need in seen:");
    expect(fake.ai.calls[0].request).toMatchObject({ feature: "explain_editorial", question: "Why a map?", selection: null });
  });
});

describe("Editorial parts and questions", () => {
  it("offers prose paragraphs, not code, headings or math blocks", () => {
    const text = "# Idea\n\nUse a map.\nIt is fast.\n\n```python\nx = 1\n\ny = 2\n```\n\n$$O(n)$$\n\nThen return.";
    expect(editorialParts(text)).toEqual(["Use a map. It is fast.", "Then return."]);
  });

  it("quotes the part, shortened to fit Rust's cap", () => {
    expect(editorialQuestion(null, "  Why?  ")).toBe("Why?");
    expect(editorialQuestion("Use a map.", "Why?")).toBe('About this part: "Use a map."\n\nWhy?');
    const long = editorialQuestion("x".repeat(5000), "Why?");
    expect(long.length).toBeLessThanOrEqual(MAX_QUESTION);
    expect(long).toContain("…");
  });
});
