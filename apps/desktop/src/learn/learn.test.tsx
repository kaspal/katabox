// The Learn pages (ADR 0029), through the whole app with the fake backend: navigation,
// home, the topic page, keyboard, input errors, the viewed rule, narrow layout, palette.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { localToday } from "@/lib/today";
import { apiModule, setFakeApi, useFakeApi } from "@/test/mockApi";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const stepLabel = () => screen.getByTestId("step-label").textContent;
const narration = () => screen.getByTestId("narration").textContent;

/** A topic whose lesson is finished opens on Code, with the full run. */
const lessonsDone = (...topics: string[]) =>
  apiModule.api.setSetting("learn.lessons", Object.fromEntries(topics.map((id) => [id, { step: 6, done: true }])));

/** "Your input" is a popover on the player's row. */
async function openInput(user: ReturnType<typeof renderApp>["user"]) {
  await user.click(screen.getByRole("button", { name: "Your input" }));
  return screen.findByLabelText(/^Your own input/);
}

async function openQuickSort(path = "/learn/sorting/quick-sort") {
  await lessonsDone("quick-sort");
  const app = renderApp(path);
  await screen.findByRole("heading", { level: 1, name: "Quick Sort" });
  return app;
}

describe("Learn navigation and home", () => {
  useFakeApi();

  it("puts Learn in the side menu between Home and Problems", async () => {
    renderApp("/");
    const nav = await screen.findByRole("navigation", { name: "Main navigation" });
    const names = within(nav)
      .getAllByRole("link")
      .map((l) => l.getAttribute("aria-label"));
    expect(names.slice(0, 5)).toEqual(["Home", "Learn", "Problems", "Practice", "Progress"]);
  });

  it("shows every subject; ones with no topics say Coming soon and are not links", async () => {
    renderApp("/learn");
    const grid = await screen.findByTestId("subjects");
    await within(grid).findByText("Sorting");
    const soon = grid.querySelectorAll("[data-coming-soon]");
    expect(soon).toHaveLength(2);
    for (const card of soon) {
      expect(card.closest("a")).toBeNull();
      expect(within(card as HTMLElement).getByText("Coming soon")).toBeInTheDocument();
    }
    const sorting = grid.querySelector('[data-subject="sorting"]')!;
    expect(sorting.tagName).toBe("A");
    expect(sorting.getAttribute("href")).toBe("/learn/topics?subject=sorting");
    expect(within(sorting as HTMLElement).getByText("0/3")).toBeInTheDocument();
    expect(within(sorting as HTMLElement).getByRole("progressbar", { name: "0 of 3 topics viewed" })).toHaveAttribute("aria-valuemax", "3");
  });

  it("searches topics", async () => {
    const { user } = renderApp("/learn");
    await screen.findByTestId("subjects");
    await user.type(screen.getByRole("searchbox", { name: "Search topics" }), "quick");
    const results = await screen.findByTestId("learn-results");
    await within(results).findByText("Quick Sort");
    expect(within(results).getAllByRole("link")).toHaveLength(1);
  });

  it("offers Continue from the remembered topic and step", async () => {
    const fake = setFakeApi();
    await fake.api.setSetting("learn.last", { subject: "sorting", topic: "quick-sort", step: 13, total: 41 });
    renderApp("/learn");
    const card = await screen.findByTestId("learn-continue");
    expect(within(card).getByText("Quick Sort")).toBeInTheDocument();
    // The step of the full run, which is on the Code tab, and its row in the path says it too.
    expect(within(card).getByRole("link", { name: "Go on from step 14" })).toHaveAttribute("href", "/learn/sorting/quick-sort?tab=code");
    expect(within(screen.getByTestId("paths")).getByText("You stopped at step 14 of 41")).toBeInTheDocument();
    await waitFor(() => expect(within(card).getByTestId("showcase")).toHaveAttribute("data-step"));
  });

  it("shows learning paths with progress and a link to the next unviewed topic", async () => {
    const fake = setFakeApi();
    await fake.api.setSetting("learn.viewed", ["bubble-sort"]);
    const { user, history } = renderApp("/learn");
    const paths = await screen.findByTestId("paths");
    expect(within(paths).getByRole("radio", { name: "Start here" })).toBeChecked();
    expect(within(paths).getByText(/^1 of 3 watched/)).toBeInTheDocument();
    expect(within(paths).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    // The next topic not watched yet is in the picture.
    expect(within(paths).getByRole("button", { name: /Insertion Sort/ })).toHaveAttribute("aria-pressed", "true");
    const hero = screen.getByTestId("learn-continue");
    expect(within(hero).getByText("Start here, step 2 of 3")).toBeInTheDocument();
    expect(within(hero).getByRole("link", { name: "Start the lesson" })).toHaveAttribute("href", "/learn/sorting/insertion-sort");
    // Another step changes the picture and stays on the page.
    await user.click(within(paths).getByRole("button", { name: /Quick Sort/ }));
    expect(screen.getByTestId("learn-continue")).toHaveAttribute("data-topic", "quick-sort");
    expect(history.location.pathname).toBe("/learn");
  });

  it("lists topics in the command palette", async () => {
    const { user } = renderApp("/");
    await screen.findByRole("navigation", { name: "Main navigation" });
    await user.keyboard("{Control>}k{/Control}");
    await user.type(await screen.findByRole("combobox"), "quick");
    const option = await screen.findByRole("option", { name: /Learn: Quick Sort/ });
    await user.click(option);
    await screen.findByRole("heading", { level: 1, name: "Quick Sort" });
  });
});

describe("Learn topic page", () => {
  const fake = useFakeApi();

  it("renders the stage, the code with markers stripped and the variables", async () => {
    await openQuickSort();
    expect(narration()).toBe("Ready. Press Play, or step through one move at a time.");
    expect(stepLabel()).toMatch(/^1 \/ \d+$/);
    const code = await screen.findByTestId("sample-code");
    expect(code.textContent).toContain("def quick_sort(a, lo, hi):");
    expect(code.textContent).not.toContain("@step");
    const scene = within(screen.getByTestId("canvas-stage")).getByRole("img", { name: /^Values in order: 38, 27, 43/ });
    expect(scene).toBeInTheDocument();
    expect(within(screen.getByTestId("scene-fallback")).getAllByRole("listitem")).toHaveLength(10);
    expect(screen.getByTestId("topic-name")).toHaveTextContent("Sorting, 3 of 3");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Theory" }));
    expect(within(await screen.findByTestId("topic-traits")).getByText("Not stable")).toBeInTheDocument();
  });

  it("steps forward and back, moving the narration, counters and highlighted line", async () => {
    const { user } = await openQuickSort();
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    expect(narration()).toBe("Partition [0..9]. The pivot is the last value: 64.");
    let current = screen.getByTestId("sample-code").querySelector('[aria-current="step"]')!;
    expect(current.getAttribute("data-line")).toBe("10");
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    expect(narration()).toBe("Is 38 smaller than 64? Yes, it belongs in the left part.");
    expect(within(screen.getByTestId("counters")).getByText("comparisons").nextSibling?.textContent).toBe("1");
    current = screen.getByTestId("sample-code").querySelector('[aria-current="step"]')!;
    expect(current.getAttribute("data-line")).toBe("13");
    await user.click(screen.getByRole("button", { name: "TypeScript" }));
    current = screen.getByTestId("sample-code").querySelector('[aria-current="step"]')!;
    expect(current.getAttribute("data-line")).toBe("12");
    await user.click(screen.getByRole("button", { name: "Step back" }));
    expect(stepLabel()).toMatch(/^2 \//);
  });

  it("Space on the focused Play button toggles exactly once", async () => {
    const { user } = await openQuickSort();
    const play = screen.getByRole("button", { name: "Play" });
    play.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Pause" })).toHaveFocus();
    await user.keyboard(" ");
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("Space, arrows and Home work on the page but never inside the input", async () => {
    const { user } = await openQuickSort();
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(stepLabel()).toMatch(/^3 \//);
    await user.keyboard("{ArrowLeft}");
    expect(stepLabel()).toMatch(/^2 \//);
    await user.keyboard("{Home}");
    expect(stepLabel()).toMatch(/^1 \//);
    const input = await openInput(user);
    await user.clear(input);
    await user.type(input, "5 4 {ArrowLeft}{ArrowRight}{Home}");
    expect(stepLabel()).toMatch(/^1 \//);
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
    expect(input).toHaveValue("5 4 ");
  });

  it("explains invalid input instead of clamping it", async () => {
    const { user } = await openQuickSort();
    const input = await openInput(user);
    const apply = async (text: string) => {
      await user.clear(input);
      await user.type(input, text);
      await user.click(screen.getByRole("button", { name: "Apply" }));
    };
    await apply("3, x");
    expect(screen.getByRole("alert")).toHaveTextContent("“x” is not a whole number.");
    expect(input).toHaveAttribute("aria-invalid", "true");
    await apply("3, 120");
    expect(screen.getByRole("alert")).toHaveTextContent("120 is out of range: use 1 to 99.");
    await apply("7");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter 2 to 16 numbers.");
    await apply("3, 1, 2");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(within(screen.getByTestId("canvas-stage")).getByRole("img", { name: /^Values in order: 3, 1, 2\./ })).toBeInTheDocument();
    expect(stepLabel()).toBe("1 / 9");
  });

  it("a preset replaces the input and restarts", async () => {
    const { user } = await openQuickSort();
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    await openInput(user);
    await user.click(screen.getByRole("button", { name: "Reversed" }));
    expect(stepLabel()).toMatch(/^1 \//);
    const values = within(screen.getByTestId("scene-fallback"))
      .getAllByRole("listitem")
      .map((li) => Number(/: (\d+),/.exec(li.textContent ?? "")![1]));
    expect(values).toEqual([...values].sort((a, b) => b - a));
  });

  it("counts the topic as viewed after stepping to the end, not after scrubbing", async () => {
    const { user } = await openQuickSort();
    const timeline = screen.getByRole("slider", { name: "Timeline" });
    const last = Number(timeline.getAttribute("max"));
    fireEvent.change(timeline, { target: { value: String(last) } });
    expect(stepLabel()).toBe(`${last + 1} / ${last + 1}`);
    const viewedCalls = () =>
      vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.viewed");
    expect(viewedCalls()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Step back" }));
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    await waitFor(() => expect(viewedCalls().at(-1)?.[1]).toEqual(["quick-sort"]));
    const days = vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.watched_on");
    expect(days.map((c) => c[1])).toEqual([{ "quick-sort": localToday() }]);
    await user.click(screen.getByTestId("topic-name"));
    const row = await screen.findByRole("option", { name: /Quick Sort/ });
    await waitFor(() => expect(within(row).getAllByRole("img")[0]).toHaveAccessibleName("You are here, Watched and solved"));
  });

  it("remembers the step when leaving, for Continue", async () => {
    const { user, history } = await openQuickSort();
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    act(() => history.push("/learn"));
    await screen.findByTestId("subjects");
    const lastCall = vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.last").at(-1);
    expect(lastCall?.[1]).toMatchObject({ subject: "sorting", topic: "quick-sort", step: 2 });
  });

  it("theory links open other topics in the app", async () => {
    const { user } = await openQuickSort();
    await user.click(screen.getByRole("tab", { name: "Theory" }));
    const theory = await screen.findByTestId("theory");
    const link = within(theory).getAllByRole("link", { name: "Insertion Sort" })[0]!;
    expect(link).toHaveAttribute("href", "/learn/sorting/insertion-sort");
    // Phase 1 added the Hoare / 3-way topic, so the old "coming soon" mention is a link now.
    expect(within(theory).getAllByRole("link", { name: /Hoare and 3-way/ })[0]).toHaveAttribute(
      "href",
      "/learn/sorting/quick-sort-3way",
    );
    expect(theory.textContent).not.toContain("Hoare and 3-way (coming soon)");
  });

  it("the Practice tab has the quiz and the linked problems", async () => {
    const { user } = await openQuickSort();
    const use = screen.getByTestId("use-it-here");
    expect(within(use).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/problems/two-sum", "/problems/valid-brackets"]);
    await user.click(screen.getByRole("tab", { name: "Practice" }));
    const questions = await screen.findAllByTestId("quiz-question");
    expect(questions).toHaveLength(3);
    await user.click(within(questions[0]!).getByRole("button", { name: "21 stays where it is" }));
    expect(within(questions[0]!).getByRole("status")).toHaveTextContent("Not quite");
    await user.click(within(questions[0]!).getByRole("button", { name: "Try again" }));
    await user.click(within(questions[0]!).getByRole("button", { name: /swapped into the smaller part/ }));
    expect(within(questions[0]!).getByRole("status")).toHaveTextContent("Correct");
    const problems = screen.getByTestId("linked-problems");
    expect(within(problems).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/problems/two-sum",
      "/problems/valid-brackets",
    ]);
  });

  it("leaves out the use-it-here list when a topic has no linked problems, but keeps the quiz tab", async () => {
    renderApp("/learn/sorting/insertion-sort");
    await screen.findByRole("heading", { level: 1, name: "Insertion Sort" });
    expect(screen.queryByTestId("use-it-here")).toBeNull();
    expect(screen.getByRole("tab", { name: "Practice" })).toBeInTheDocument();
  });

  it("compares two sorts side by side on one input, with one player, and never counts as viewing", async () => {
    const { user } = await openQuickSort();
    await user.click(screen.getByRole("button", { name: "Compare with" }));
    await user.click(await screen.findByRole("menuitem", { name: "Bubble Sort" }));
    const cmp = await screen.findByTestId("compare");
    expect(within(cmp).getByRole("heading", { level: 3, name: "Quick Sort" })).toBeInTheDocument();
    expect(within(cmp).getByRole("heading", { level: 3, name: "Bubble Sort" })).toBeInTheDocument();
    expect(within(cmp).getAllByTestId("narration")).toHaveLength(2);
    expect(screen.queryByTestId("canvas-stage")).toBeNull();

    // One timeline for both: as long as the longer run; the shorter one waits, finished.
    const timeline = within(cmp).getByRole("slider", { name: "Timeline" });
    const last = Number(timeline.getAttribute("max"));
    expect(within(cmp).queryAllByTestId("compare-finished")).toHaveLength(0);
    fireEvent.change(timeline, { target: { value: String(last) } });
    expect(within(cmp).getAllByTestId("compare-finished")).toHaveLength(2);
    // Step back from the end: the longer run is no longer finished, the shorter still is.
    await user.click(within(cmp).getByRole("button", { name: "Step back" }));
    await user.click(within(cmp).getByRole("button", { name: "Step forward" }));
    expect(within(cmp).getAllByTestId("compare-finished")).toHaveLength(2);
    const viewedCalls = vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.viewed");
    expect(viewedCalls).toHaveLength(0);

    // Both panes run on the same input.
    const values = (k: number) =>
      [...within(screen.getByTestId(`compare-pane-${k}`)).getByTestId("scene-fallback").querySelectorAll("li")].map(
        (li) => li.textContent,
      ).length;
    expect(values(0)).toBe(values(1));

    await user.click(within(cmp).getByTestId("compare-exit"));
    expect(screen.queryByTestId("compare")).toBeNull();
    expect(screen.getByTestId("canvas-stage")).toBeInTheDocument();
  });

  it("says that insertion sort lifts the key above the gap", async () => {
    await lessonsDone("insertion-sort");
    const { user } = renderApp("/learn/sorting/insertion-sort");
    await screen.findByRole("heading", { level: 1, name: "Insertion Sort" });
    await user.click(screen.getByRole("button", { name: "Step forward" }));
    expect(screen.getByTestId("canvas-scene").getAttribute("aria-label")).toContain("Key 27 lifted above position 1.");
    expect(within(screen.getByTestId("counters")).getByText("shifts")).toBeInTheDocument();
  });

  it("an unknown topic says so, with a way back", async () => {
    renderApp("/learn/sorting/heap-sort");
    expect(await screen.findByTestId("topic-not-found")).toHaveTextContent("Topic not found");
    expect(screen.getByRole("link", { name: "Back to Learn" })).toHaveAttribute("href", "/learn");
  });

  it("shows the topic in Spanish", async () => {
    const f = setFakeApi();
    await f.api.setSetting("ui_lang", "es");
    await lessonsDone("quick-sort");
    renderApp("/learn/sorting/quick-sort");
    await screen.findByRole("heading", { level: 1, name: "Ordenación rápida (Quick Sort)" });
    expect(narration()).toBe("Listo. Pulsa Reproducir o avanza paso a paso.");
    expect(screen.getByRole("button", { name: "Reproducir" })).toBeInTheDocument();
  });
});

describe("Learn narrow layout", () => {
  useFakeApi();

  it("stacks the panels, and the topics open from the name", async () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ ...original(q), matches: q.includes("max-width") })) as typeof window.matchMedia;
    try {
      const { user } = await openQuickSort();
      expect(screen.getByTestId("learn-narrow")).toBeInTheDocument();
      expect(screen.queryByRole("navigation", { name: "Topics" })).toBeNull();
      await user.click(screen.getByTestId("topic-name"));
      expect(within(await screen.findByRole("dialog")).getAllByRole("option")).toHaveLength(3);
      // No room to keep the list open.
      expect(screen.queryByRole("button", { name: "Keep the list open" })).toBeNull();
    } finally {
      window.matchMedia = original;
    }
  });
});
