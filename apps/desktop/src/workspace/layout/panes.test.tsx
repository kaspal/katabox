// The three layouts of the solve page (ADR 0052): one editor, one results pane, moved and never
// made again. The real resizable panels here, not the stub: their sizes are part of it.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import type { InterviewView } from "@/bindings";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";

vi.unmock("@/components/ui/resizable");
vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const CODE = `def two_sum(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, n in enumerate(nums):
        need = target - n
        if need in seen:
            return [seen[need], i]
        seen[n] = i
    return []
`;
/** Without a pointer-down: with no layout here, the real panels take every one of them for a
 * grab of their separator (see `test/resizableStub.tsx`). */
function click(el: HTMLElement) {
  fireEvent.mouseDown(el);
  el.focus();
  fireEvent.click(el);
}
async function open() {
  const fake = setFakeApi({ lastLanguage: "python", drafts: { "two-sum:python": CODE }, settings: { "workspace.layout": { main: { problem: 31, work: 69 }, right: { editor: 44, results: 56 } } } } as Parameters<typeof setFakeApi>[0]);
  const { user } = renderApp("/problems/two-sum");
  const host = await screen.findByTestId("code-editor");
  await waitFor(() => expect(host.querySelector(".cm-editor")).not.toBeNull());
  // A breakpoint on `seen[n] = i`, so the program pauses.
  const view = EditorView.findFromDOM(host.querySelector(".cm-editor") as HTMLElement)!;
  view.dispatch({ selection: { anchor: view.state.doc.line(7).from } });
  view.focus();
  await user.keyboard("{F9}");
  const card = (await screen.findByText("Example 1")).closest("section")!;
  click(within(card).getByRole("button", { name: "Debug this case" }));
  const panel = await screen.findByTestId("debug-panel");
  click(await screen.findByTestId("visualize-bottom-tab"));
  await screen.findByTestId("viz-nums");
  return { fake, user, panel };
}
/** What must be the very same thing before and after, not a new one that looks alike. */
const PARTS = "[data-pane], [role=tab], [role=tabpanel], .cm-editor, .cm-scroller, .cm-content";
const page = () => screen.getByTestId("workspace-panels");
const parts = () => [...page().querySelectorAll(PARTS)];
const status = () => screen.getByTestId("debug-status").textContent;
const view = () => EditorView.findFromDOM(document.querySelector("[data-testid=code-editor] .cm-editor") as HTMLElement)!;
async function pick(name: string) {
  const icon = screen.getByRole("radio", { name: new RegExp(`^${name}`) });
  click(icon);
  await waitFor(() => expect(icon).toBeChecked());
}

describe("The three layouts", () => {
  useFakeApi();

  it("moves the same parts: the cursor, the undo history, the scroll places, the session and its step stay", async () => {
    const { fake } = await open();
    const v = view(), step = status(), before = parts();
    expect(page()).toHaveAttribute("data-layout", "text");
    expect(before.length).toBeGreaterThan(12);
    const scroll = [...page().querySelectorAll<HTMLElement>(".overflow-auto, .cm-scroller")];
    expect(scroll.length).toBeGreaterThan(1);
    scroll.forEach((e, k) => (e.scrollTop = 40 + k));
    const cursor = v.state.selection.main.head;
    const calls = [fake.api.debugAction, fake.api.debugStart, fake.api.debugEnd, fake.api.debugInspect, fake.api.run].map((f) => vi.mocked(f));
    calls.forEach((f) => f.mockClear());
    for (const [name, id] of [["Code and picture", "picture"], ["Only code", "code"], ["Text and code", "text"]]) {
      await pick(name!);
      expect(page()).toHaveAttribute("data-layout", id);
      const now = parts();
      expect(now).toHaveLength(before.length);
      now.forEach((e, k) => expect(e).toBe(before[k]));
      // Out of view is also out of reach.
      expect(page().querySelector("[data-pane=problem]")!.hasAttribute("inert")).toBe(id !== "text");
      expect(screen.getByTestId("results-content").hasAttribute("inert")).toBe(id === "code");
      expect(view()).toBe(v);
      expect(v.state.selection.main.head).toBe(cursor);
      if (id !== "code") expect(status()).toBe(step);
    }
    scroll.forEach((e, k) => expect(e.scrollTop).toBe(40 + k));
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });

  it("keeps the undo history", async () => {
    const { user } = await open();
    click(screen.getAllByRole("button", { name: /^Stop debugging/ })[0]!);
    await waitFor(() => expect(view().state.readOnly).toBe(false));
    const v = view();
    v.focus();
    v.dispatch({ changes: { from: 0, insert: "# mine\n" }, userEvent: "input.type" });
    await pick("Code and picture");
    v.focus();
    await user.keyboard("{Control>}z{/Control}");
    expect(v.state.doc.toString()).toBe(CODE);
  });

  it.each(["icon", "Escape", "shortcut", "button"])("Code and picture comes and goes (%s)", async (way) => {
    const { user } = await open();
    if (way === "shortcut") await user.keyboard("{Control>}{Shift>}e{/Shift}{/Control}");
    else if (way === "button") click(screen.getByTestId("wide-open"));
    else await pick("Code and picture");
    await waitFor(() => expect(page()).toHaveAttribute("data-layout", "picture"));
    expect(screen.getByRole("radio", { name: /^Code and picture/ })).toBeChecked();
    expect(screen.getByTestId("viz-nums")).toHaveAttribute("data-kind", "array");
    if (way === "Escape") {
      // In the editor Escape belongs to the editor.
      (document.activeElement as HTMLElement | null)?.blur();
      await user.keyboard("{Escape}");
    } else if (way === "shortcut") await user.keyboard("{Control>}{Shift>}e{/Shift}{/Control}");
    else await pick("Text and code");
    await waitFor(() => expect(page()).toHaveAttribute("data-layout", "text"));
  });

  it("steps the session in Code and picture, marks what changed, and keeps the step on leaving", async () => {
    await open();
    await pick("Code and picture");
    const was = status();
    click(screen.getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(status()).not.toBe(was));
    const now = status();
    expect(document.querySelector("[data-variable][data-changed]")).not.toBeNull();
    await pick("Text and code");
    expect(status()).toBe(now);
  });

  it("stays when the session ends, and works without one", async () => {
    await open();
    await pick("Code and picture");
    click(screen.getByRole("button", { name: /^Stop debugging/ }));
    await waitFor(() => expect(screen.queryByTestId("debug-visualize")).toBeNull());
    expect(page()).toHaveAttribute("data-layout", "picture");
    expect(await screen.findByTestId("visualize-before")).toBeInTheDocument();
    await waitFor(() => expect(view().state.readOnly).toBe(false));
    click(screen.getByRole("tab", { name: "Testcases" }));
    expect(screen.getByTestId("public-1")).toBeInTheDocument();
  });

  it("a tab opens the results from Only code, and the layout is remembered beside the old sizes", async () => {
    const { fake } = await open();
    await pick("Only code");
    click(screen.getByRole("tab", { name: "Testcases" }));
    await waitFor(() => expect(page()).toHaveAttribute("data-layout", "text"));
    await pick("Only code");
    // The one that is open already, too.
    click(screen.getByRole("tab", { name: "Testcases" }));
    await waitFor(() => expect(page()).toHaveAttribute("data-layout", "text"));
    await pick("Code and picture");
    await waitFor(() =>
      expect(fake.api.setSetting).toHaveBeenLastCalledWith("workspace.layout", {
        layout: "picture",
        text: { main: { problem: 31, work: 69 }, right: { editor: 44, results: 56 } },
      }),
    );
  });
});

/** By its words: a tab out of view has no name for a screen reader. */
const tabOf = (name: string) => [...document.querySelectorAll<HTMLElement>("[data-pane=problem] [role=tab]")].find((e) => e.textContent!.startsWith(name))!;

describe("Locks hold in every layout", () => {
  useFakeApi();
  const LAYOUTS = ["Text and code", "Code and picture", "Only code"];
  const summary = (id: string, title: string) => ({ id, title, difficulty: "medium" as const, pattern: "stack", rank: 2, mode: "function" as const, tags: [], status: null, fix: false, pack: null });
  const interview = (): InterviewView => ({ id: 1, started_at: Date.now() - 60_000, ends_at: Date.now() + 30 * 60_000, duration_s: 2700, remaining_s: 1800, mix: "medium+hard", languages: ["python"], problems: [summary("valid-brackets", "Valid Brackets")] });
  /** The text pane shows only the lock, whichever layout it is asked from. */
  async function locked(tabs: string[], id: string) {
    for (const layout of LAYOUTS) {
      await pick(layout);
      for (const tab of tabs) {
        const trigger = tabOf(tab);
        // Out of view the pane is inert: nothing in it can be reached.
        if (layout !== "Text and code") expect(trigger.closest("[inert]")).not.toBeNull();
        click(trigger);
        const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
        await waitFor(() => expect(within(panel).getByTestId(id)).toBeInTheDocument());
        expect(panel.querySelectorAll("button, a, .cm-editor, .kb-prose")).toHaveLength(0);
      }
    }
  }

  it("a mock interview", async () => {
    setFakeApi({ interview: interview(), lastLanguage: "python" });
    renderApp("/problems/valid-brackets");
    await screen.findByTestId("code-editor");
    await locked(["Hints", "Editorial", "Submissions", "History"], "interview-locked");
    for (const layout of LAYOUTS) {
      await pick(layout);
      expect(screen.queryByRole("button", { name: /Solve in/ })).toBeNull();
      click(screen.getByRole("tab", { name: "Tutor" }));
      expect(await screen.findByTestId("tutor-locked")).toBeInTheDocument();
    }
  });

  it("a kata", async () => {
    const { user } = (setFakeApi({ lastLanguage: "python" }), renderApp("/kata"));
    await user.click(within(await screen.findByTestId("kata-daily")).getByRole("button", { name: /Start the daily kata/ }));
    await screen.findByTestId("kata-bar");
    await screen.findByTestId("code-editor");
    await locked(["Hints", "Editorial", "Submissions", "Notes", "History"], "kata-locked");
    for (const layout of LAYOUTS) {
      await pick(layout);
      expect(screen.getByTestId("kata-clock")).toBeInTheDocument();
      click(screen.getByRole("tab", { name: "Tutor" }));
      expect(await screen.findByTestId("tutor-locked")).toBeInTheDocument();
    }
  });

  it("a review", async () => {
    setFakeApi({ lastLanguage: "python", reviewsDue: ["two-sum"] });
    renderApp("/problems/two-sum?review=true");
    await screen.findByTestId("code-editor");
    await locked(["Submissions", "History"], "review-locked");
    for (const layout of LAYOUTS) {
      await pick(layout);
      expect(screen.getByTestId("review-banner")).toHaveTextContent("your earlier code is hidden");
    }
  });

  it("an assignment without hints: the app refuses, and no layout shows one", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    vi.mocked(fake.api.unlockedHints).mockRejectedValue({ code: "assignment_locked", message: "locked" });
    vi.mocked(fake.api.editorial).mockRejectedValue({ code: "assignment_locked", message: "locked" });
    renderApp("/problems/two-sum");
    await screen.findByTestId("code-editor");
    for (const layout of LAYOUTS) {
      await pick(layout);
      for (const tab of ["Hints", "Editorial"]) {
        const trigger = tabOf(tab);
        click(trigger);
        const panel = document.getElementById(trigger.getAttribute("aria-controls")!)!;
        await waitFor(() => expect(panel.querySelector("[role=alert]")).not.toBeNull(), { timeout: 5000 });
        expect(panel.querySelector(".kb-prose")).toBeNull();
      }
    }
  });
});
