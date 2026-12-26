// The topic page with the new graphics (ADR 0049), through the whole app: the stage area and
// its controls, popovers and focus, what the canvas is asked to do, and the way back to
// today's stage. jsdom has no canvas, so the context only records; poses and layout have
// their own tests in `poses/`.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { THEMES, type Stage } from "@katabox/stage/canvas";
import { renderApp } from "@/test/renderApp";
import { useFakeCanvas } from "@/test/fakeCanvas";
import { apiModule, setFakeApi, useFakeApi } from "@/test/mockApi";
import { fakeTopic } from "@/test/fakeLearn";
import { localize } from "../lesson/check";
import { lessonFile } from "../lesson/files";
import { defaultInput } from "../poses/testing";
import { TRACERS } from "../tracers";
import { NEW_GRAPHICS_KEY } from "./useNewGraphics";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

useFakeCanvas();
beforeEach(() => localStorage.setItem(NEW_GRAPHICS_KEY, "on"));

const stage = () => (window as unknown as { kbStage: Stage }).kbStage;
const stepLabel = () => screen.getByTestId("step-label").textContent;
const narration = () => screen.getByTestId("narration");
const button = (name: string | RegExp) => screen.getByRole("button", { name });
/** The full run: the lesson is read, so the page opens on Code. */
async function open(id = "quick-sort", subject = "sorting") {
  await apiModule.api.setSetting("learn.lessons", { [id]: { step: 6, done: true } });
  const app = renderApp(`/learn/${subject}/${id}`);
  await screen.findByTestId("canvas-stage");
  return app;
}

describe("the new stage area", () => {
  const fake = useFakeApi();

  it("shows the scene with its text, counters, narration and player; the right pane stays", async () => {
    await open();
    expect(screen.queryByTestId("stage")).toBeNull();
    expect(screen.getByTestId("canvas-scene")).toHaveAttribute("role", "img");
    expect(screen.getByRole("img", { name: /^Values in order: 38, 27, 43/ })).toBe(screen.getByTestId("canvas-scene"));
    expect(within(screen.getByTestId("scene-fallback")).getAllByRole("listitem")).toHaveLength(10);
    expect(within(screen.getByTestId("counters")).getByText("comparisons")).toBeInTheDocument();
    // As wide as the run's longest number from the start, so the scene never moves for them.
    for (const n of screen.getByTestId("counters").querySelectorAll<HTMLElement>("dd")) expect(n.style.minWidth).toBe("2ch");
    expect(narration()).toHaveTextContent("Ready. Press Play, or step through one move at a time.");
    expect(narration()).toHaveAttribute("aria-live", "polite");
    // Room for the longest sentence: hidden copies, not read out.
    for (const el of narration().parentElement!.querySelectorAll("span")) expect(el).toHaveAttribute("aria-hidden", "true");
    expect(stepLabel()).toMatch(/^1 \/ \d+$/);
    expect(await screen.findByTestId("sample-code")).toBeInTheDocument();
    expect(screen.queryByTestId("step-card")).toBeNull();
  });

  it.each([["backtracking", "subsets"], ["math-geometry", "convex-hull"], ["databases", "group-by"]])("%s/%s is drawn from above only: no switch, whatever view was chosen", async (subject, id) => {
    const base = fakeTopic("quick-sort", "en")!, def = TRACERS[id]!;
    vi.mocked(fake().api.learnTopic).mockResolvedValue({ topic: { ...base, id, subject, default_input: defaultInput(def), quiz: [], lesson: localize(lessonFile(subject, id), "en") }, problems: [] });
    await open(id, subject);
    expect(screen.queryByTestId("view-switch")).toBeNull();
    expect(stage().view).toBe("2d");
    expect(button("Colours")).toBeInTheDocument();
  });

  it("the player row and the shortcuts work, and a step moves the canvas", async () => {
    const { user } = await open();
    const show = vi.spyOn(stage(), "show");
    await user.click(button("Step forward"));
    expect(stepLabel()).toMatch(/^2 \//);
    expect(show).toHaveBeenCalledTimes(1);
    (document.activeElement as HTMLElement).blur();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowLeft}");
    expect(stepLabel()).toMatch(/^3 \//);
    await user.keyboard("{Home}");
    expect(stepLabel()).toMatch(/^1 \//);
    await user.keyboard(" ");
    expect(button("Pause")).toBeInTheDocument();
    await user.keyboard(" ");
    expect(button("Play")).toBeInTheDocument();
    button("Play").focus();
    await user.keyboard(" ");
    expect(button("Pause")).toHaveFocus();
    await user.click(button("Pause"));
    // Speed goes round and is remembered.
    await user.click(button("Speed: 1×"));
    expect(button("Speed: 2×")).toBeInTheDocument();
    expect(stage().speed).toBe(2.4);
    expect(vi.mocked(fake().api.setSetting).mock.calls.some(([, v]) => v === 2)).toBe(true);
  });

  it("dragging the timeline follows quickly and does not count as viewing; stepping to the end does", async () => {
    const { user } = await open();
    const show = vi.spyOn(stage(), "show");
    const timeline = screen.getByRole("slider", { name: "Timeline" });
    const last = Number(timeline.getAttribute("max"));
    fireEvent.change(timeline, { target: { value: String(last) } });
    expect(show).toHaveBeenLastCalledWith(expect.anything(), 110);
    fireEvent.pointerUp(timeline);
    const viewed = () => vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.viewed");
    expect(viewed()).toHaveLength(0);
    await user.click(button("Step back"));
    expect(show).toHaveBeenLastCalledWith(expect.anything(), undefined);
    await user.click(button("Step forward"));
    await waitFor(() => expect(viewed().at(-1)?.[1]).toEqual(["quick-sort"]));
  });

  it("Your input: focus goes in and comes back, errors stay, a good input closes it", async () => {
    const { user } = await open();
    await user.click(button("Step forward"));
    await user.click(button("Your input"));
    const pop = await screen.findByRole("dialog", { name: "Your input" });
    await waitFor(() => expect(pop.contains(document.activeElement)).toBe(true));
    const input = within(pop).getByLabelText(/^Your own input/);
    await user.clear(input);
    await user.type(input, "3, x{ArrowLeft}{Home}");
    expect(stepLabel()).toMatch(/^2 \//);
    await user.click(within(pop).getByRole("button", { name: "Apply" }));
    expect(within(pop).getByRole("alert")).toHaveTextContent("“x” is not a whole number.");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(button("Your input")).toHaveFocus());
    await user.click(button("Your input"));
    expect(screen.queryByRole("alert")).toBeNull();
    const again = screen.getByLabelText(/^Your own input/);
    await user.clear(again);
    await user.type(again, "3, 1, 2");
    await user.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByRole("img", { name: /^Values in order: 3, 1, 2\./ })).toBeInTheDocument();
    expect(stepLabel()).toBe("1 / 9");
    await waitFor(() => expect(button("Your input")).toHaveFocus());
    await user.click(button("Your input"));
    await user.click(await screen.findByRole("button", { name: "Reversed" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Colours opens the legend in the families the scene uses", async () => {
    const { user } = await open("bubble-sort");
    const colours = button("Colours");
    expect(colours).toHaveAttribute("aria-expanded", "false");
    await user.click(colours);
    const legend = screen.getByRole("list", { name: "Legend" });
    const families = [...legend.querySelectorAll("[data-family]")].map((e) => e.getAttribute("data-family"));
    // Comparing, swapping, in final place. Resting blocks are sand and need no entry.
    expect(families).toEqual(["orange", "red", "green"]);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list", { name: "Legend" })).toBeNull();
    expect(colours).toHaveFocus();
  });

  it("the Iso / 2D switch turns the camera, also in the middle of a move, and is remembered per topic", async () => {
    await fake().api.setSetting("practice.visualizations", "remember");
    const { user } = await open();
    expect(stage().view).toBe("2d");
    await user.click(button("Step forward"));
    expect(stage().busy).toBe(true);
    const before = stage();
    await user.click(screen.getByRole("radio", { name: "Iso" }));
    expect(stage()).toBe(before);
    expect(stage().view).toBe("iso");
    expect(vi.mocked(fake().api.setSetting).mock.calls.at(-1)).toEqual(["practice.visualizations.topics", { "quick-sort": "iso" }]);
  });

  it("a theme change in the middle of a move recolours the same stage", async () => {
    const { user } = await open();
    const s = stage();
    await user.click(button("Step forward"));
    expect(s.motion.busy).toBe(true);
    await act(async () => {
      document.documentElement.classList.add("dark");
      document.documentElement.dataset.theme = "ink";
    });
    await waitFor(() => expect([...s.motion.solids.values()].every((p) => p.c === THEMES.ink.fam[p.f ?? "sand"])).toBe(true));
    expect(stage()).toBe(s);
    expect(stepLabel()).toMatch(/^2 \//);
  });

  it.each(["reduce-motion", "motion-off"])("%s shows each step finished, with no frames in between", async (cls) => {
    // What the app's own Motion setting puts on <html>.
    await fake().api.setSetting("ui.motion", cls === "motion-off" ? "off" : "reduced");
    const { user } = await open();
    await waitFor(() => expect(document.documentElement).toHaveClass(cls));
    const advance = vi.spyOn(stage(), "advance");
    for (const name of ["Step forward", "Step forward", "Step back"]) {
      await user.click(button(name));
      expect(stage().busy).toBe(false);
    }
    await user.click(screen.getByRole("radio", { name: "Iso" }));
    expect(stage().busy).toBe(false);
    expect(advance).not.toHaveBeenCalled();
  });

  it("frames stop when the scene is still or the window hidden, and leaving frees the canvas", async () => {
    const { user, history } = await open();
    const s = stage(), cv = s.cv;
    await waitFor(() => expect(s.busy).toBe(false));
    const advance = vi.spyOn(s, "advance");
    await new Promise((r) => setTimeout(r, 120));
    expect(advance).not.toHaveBeenCalled();
    const state = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    await user.click(button("Step forward"));
    await new Promise((r) => setTimeout(r, 120));
    expect(advance).not.toHaveBeenCalled();
    state.mockRestore();
    document.dispatchEvent(new Event("visibilitychange"));
    await waitFor(() => expect(advance).toHaveBeenCalled());
    act(() => history.push("/learn"));
    await screen.findByTestId("subjects");
    expect([cv.width, cv.height]).toEqual([0, 0]);
    // Back on the topic: a new stage at the remembered step.
    act(() => history.push("/learn/sorting/quick-sort"));
    await screen.findByTestId("canvas-stage");
    expect(stepLabel()).toMatch(/^2 \//);
    expect(stage()).not.toBe(s);
  });
});

describe("the Lesson tab on the new stage", () => {
  useFakeApi();
  it("fills the pane, plays the stretch once and leaves the full run as it was", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = await open();
      await user.click(button("Step forward"));
      await user.click(screen.getByRole("tab", { name: "Lesson" }));
      const lesson = await screen.findByTestId("canvas-lesson");
      expect(screen.queryByTestId("canvas-stage")).toBeNull();
      expect(screen.queryByTestId("narration")).toBeNull();
      expect(screen.queryByRole("slider", { name: "Timeline" })).toBeNull();
      expect(screen.getByRole("radio", { name: "2D" })).toBeInTheDocument();
      expect(button("Colours")).toBeInTheDocument();
      await user.click(screen.getByTestId("lesson-next"));
      const picture = () => screen.getByTestId("lesson-picture").textContent!;
      const count = Number(/of (\d+)/.exec(picture())![1]);
      const from = Number(lesson.dataset.frame);
      for (let k = 1; k < count; k++) act(() => void vi.advanceTimersByTime(1500));
      expect(picture()).toBe(`Picture ${count} of ${count}`);
      expect(Number(lesson.dataset.frame)).toBeGreaterThan(from);
      expect(screen.getByTestId("lesson-play")).toHaveTextContent("Play again");
      await user.click(button("Step back"));
      expect(picture()).toBe(`Picture ${count - 1} of ${count}`);
      await user.click(screen.getByRole("tab", { name: "Code" }));
      await screen.findByTestId("canvas-stage");
      expect(stepLabel()).toMatch(/^2 \//);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the New graphics switch", () => {
  const fake = useFakeApi();
  const toggle = () => screen.queryByRole("switch", { name: "New graphics" });

  it("swaps the stage area at the same step and view, and is remembered", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("radio", { name: "Iso" }));
    await user.click(button("Step forward"));
    await user.click(button("Step forward"));
    await user.click(toggle()!);
    expect(screen.getByTestId("stage")).toBeInTheDocument();
    expect(screen.queryByTestId("canvas-stage")).toBeNull();
    expect(stepLabel()).toMatch(/^Step 3 of/);
    expect(screen.getByRole("radio", { name: "Iso" })).toBeChecked();
    expect(localStorage.getItem(NEW_GRAPHICS_KEY)).toBe("off");
    await user.click(toggle()!);
    await screen.findByTestId("canvas-stage");
    expect(stepLabel()).toMatch(/^3 \//);
  });

  it.each([["theme", "blueprint", "blueprint"], ["ui.contrast", "high", "paper-hc"]])("%s = %s has its own canvas theme", async (key, value, theme) => {
    await fake().api.setSetting(key, value);
    await open();
    await waitFor(() => expect([...stage().motion.solids.values()].every((p) => p.c === THEMES[theme as "blueprint"].fam[p.f ?? "sand"])).toBe(true));
  });

  it("a whole-scene button comes with the zoom and goes with it", async () => {
    const { user } = await open();
    expect(screen.queryByTestId("whole-scene")).toBeNull();
    fireEvent.keyDown(document.body, { key: "+" });
    await user.click(await screen.findByRole("button", { name: "Whole scene" }));
    await waitFor(() => expect(screen.queryByTestId("whole-scene")).toBeNull());
  });

  it("Compare keeps today's scenes", async () => {
    const { user } = await open();
    await user.click(button("Compare with…"));
    await user.click(await screen.findByRole("menuitem", { name: "Bubble Sort" }));
    await screen.findByTestId("compare");
    expect(screen.queryByTestId("canvas-stage")).toBeNull();
    expect(toggle()).toBeNull();
    await user.click(screen.getByTestId("compare-exit"));
    await screen.findByTestId("canvas-stage");
  });

  it("speaks the UI language", async () => {
    const f = setFakeApi();
    await f.api.setSetting("ui_lang", "pt-BR");
    await open();
    expect(button("Sua entrada")).toBeInTheDocument();
    expect(button("Cores")).toBeInTheDocument();
  });
});
