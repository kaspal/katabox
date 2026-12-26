// The wide view (D8): code left, drawing right, over a workspace that stays as it was. The
// real resizable panels here, not the stub: their sizes are part of what must come back.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { useFakeCanvas } from "@/test/fakeCanvas";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";

vi.unmock("@/components/ui/resizable");
vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
useFakeCanvas();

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
const media = window.matchMedia;
let room = true;
const narrower = new Set<() => void>();
beforeEach(() => {
  room = true;
  narrower.clear();
  window.matchMedia = ((q: string) =>
    q.includes("min-width: 1000px")
      ? { get matches() { return room; }, media: q, addEventListener: (_: string, cb: () => void) => narrower.add(cb), removeEventListener: (_: string, cb: () => void) => narrower.delete(cb) }
      : media(q)) as typeof window.matchMedia;
  return () => void (window.matchMedia = media);
});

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
  const card = (await screen.findByText("Public 1")).closest("section")!;
  click(within(card).getByRole("button", { name: "Debug this case" }));
  const panel = await screen.findByTestId("debug-panel");
  click(await screen.findByTestId("visualize-bottom-tab"));
  await screen.findByTestId("viz-nums");
  return { fake, user, panel };
}
const PARTS = "[data-panel], [role=tab], [role=tabpanel], .cm-editor, .cm-scroller, figure, canvas";
/** Everything the reader would notice: sizes, the open tab, how far each pane was scrolled. */
function lookOf(panels: HTMLElement) {
  return {
    sizes: [...panels.querySelectorAll<HTMLElement>("[data-panel], [data-slot=resizable-panel]")].map((p) => p.getAttribute("style")),
    tabs: [...panels.querySelectorAll("[role=tab][aria-selected=true]")].map((t) => t.textContent),
    scrolled: [...panels.querySelectorAll("*")].filter((e) => e.scrollTop > 0).map((e) => [e.className, e.scrollTop]),
  };
}
const status = () => screen.getAllByTestId("debug-status").at(-1)!.textContent;

describe("The wide view", () => {
  useFakeApi();

  it.each(["button", "Escape", "shortcut"])("comes and goes (%s) and leaves the workspace, the session and the step as they were", async (way) => {
    const { fake, user } = await open();
    const panels = screen.getByTestId("workspace-panels");
    // The reader scrolled the statement, the code and the results.
    const scroll = [...panels.querySelectorAll<HTMLElement>(".overflow-auto, .cm-scroller")];
    expect(scroll.length).toBeGreaterThan(1);
    scroll.forEach((e, k) => (e.scrollTop = 40 + k));
    const before = lookOf(panels), parts = [...panels.querySelectorAll(PARTS)], step = status();
    expect(before.sizes.length).toBeGreaterThanOrEqual(4);
    expect(before.tabs).toContain("Visualize");
    const opener = screen.getByTestId("wide-open");
    const calls = [fake.api.debugAction, fake.api.debugInspect, fake.api.debugStart, fake.api.debugEnd].map((f) => vi.mocked(f));
    calls.forEach((f) => f.mockClear());

    click(opener);
    const wide = await screen.findByTestId("wide-view");
    expect(panels).toHaveAttribute("inert");
    expect(within(wide).getByTestId("wide-close")).toHaveFocus();
    expect(within(wide).getByTestId("viz-nums")).toHaveAttribute("data-kind", "array");
    expect(within(wide).getByRole("toolbar", { name: "Debugger" })).toBeInTheDocument();
    await waitFor(() => expect(within(wide).getByTestId("code-editor").querySelector("[data-debug-line]")).not.toBeNull());
    expect(status()).toBe(step);

    if (way === "button") click(within(wide).getByTestId("wide-close"));
    else if (way === "Escape") await user.keyboard("{Escape}");
    else await user.keyboard("{Control>}{Shift>}e{/Shift}{/Control}");
    await waitFor(() => expect(screen.queryByTestId("wide-view")).toBeNull());
    expect(panels).not.toHaveAttribute("inert");
    // The very same elements, not new ones that look alike.
    expect(screen.getByTestId("workspace-panels")).toBe(panels);
    const now = [...panels.querySelectorAll(PARTS)];
    expect(parts.length).toBeGreaterThan(10);
    expect(now).toHaveLength(parts.length);
    now.forEach((e, k) => expect(e).toBe(parts[k]));
    expect(lookOf(panels)).toEqual(before);
    expect(opener).toHaveFocus();
    expect(status()).toBe(step);
    // The same session: nothing ran, nothing was asked again.
    for (const call of calls) expect(call).not.toHaveBeenCalled();
  });

  it("steps the same session, shows the variables that changed, and keeps the step on leaving", async () => {
    const { user } = await open();
    click(screen.getByTestId("wide-open"));
    const wide = await screen.findByTestId("wide-view");
    const was = status();
    click(within(wide).getByRole("button", { name: "Step over" }));
    await waitFor(() => expect(status()).not.toBe(was));
    const now = status();
    expect(wide.querySelector("[data-variable][data-changed]")).not.toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("wide-view")).toBeNull());
    expect(status()).toBe(now);
  });

  it("is off by default, needs room, and closes when the window gets too narrow", async () => {
    room = false;
    await open();
    expect(screen.queryByTestId("wide-open")).toBeNull();
    fireEvent.keyDown(window, { key: "E", ctrlKey: true, shiftKey: true });
    expect(screen.queryByTestId("wide-view")).toBeNull();
    room = true;
    narrower.forEach((cb) => cb());
    click(await screen.findByTestId("wide-open"));
    await screen.findByTestId("wide-view");
    room = false;
    narrower.forEach((cb) => cb());
    await waitFor(() => expect(screen.queryByTestId("wide-view")).toBeNull());
  });

  it("ends with the session", async () => {
    await open();
    click(screen.getByTestId("wide-open"));
    const wide = await screen.findByTestId("wide-view");
    click(within(wide).getByRole("button", { name: /^Stop/ }));
    await waitFor(() => expect(screen.queryByTestId("wide-view")).toBeNull());
    expect(screen.queryByTestId("wide-open")).toBeNull();
  });
});
