// The Lesson tab (ADR 0050) in the app with the fake backend: it opens first, plays the
// stage, asks, goes on by mouse and keys, saves its place, and gives the full run back.
import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";
import { lessonFile } from "./files";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const LESSON = lessonFile("sorting", "quick-sort");
const LAST = LESSON.steps.length - 1;
const ASK = LESSON.steps.findIndex((s) => s.predict);
const QUESTION = LESSON.steps[ASK]!.predict!;
const title = () => within(screen.getByTestId("lesson")).getByRole("heading", { level: 2 });

/** Motion off by the system: each stretch opens on its last picture, so nothing waits. */
function reduceMotion() {
  const original = window.matchMedia;
  window.matchMedia = ((q: string) => ({ ...original(q), matches: q.includes("prefers-reduced-motion") })) as typeof window.matchMedia;
  return () => void (window.matchMedia = original);
}

describe("Lesson tab", () => {
  const fake = useFakeApi();
  const saved = () => vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.lessons").at(-1)?.[1];
  async function open(lessons?: Record<string, { step: number; done: boolean }>) {
    if (lessons) await fake().api.setSetting("learn.lessons", lessons);
    const app = renderApp("/learn/sorting/quick-sort");
    await screen.findByRole("heading", { level: 1, name: "Quick Sort" });
    return app;
  }
  async function still<T>(body: () => Promise<T>) {
    const restore = reduceMotion();
    try {
      return await body();
    } finally {
      restore();
    }
  }

  it("opens first on an unfinished lesson, drives the stage and shows one text only", async () => {
    await open();
    const tabs = screen.getAllByRole("tab").map((x) => x.textContent);
    expect(tabs).toEqual(["Lesson", "Theory", "Code", "Practice"]);
    expect(screen.getByRole("tab", { name: "Lesson" })).toHaveAttribute("aria-selected", "true");
    expect(title()).toHaveTextContent(LESSON.steps[0]!.title.en);
    expect(screen.getByTestId("lesson-step")).toHaveTextContent(`Step 1 of ${LAST + 1}`);
    expect(screen.getByTestId("canvas-lesson")).toBeInTheDocument();
    expect(screen.queryByTestId("canvas-stage")).toBeNull();
    expect(screen.queryByTestId("narration")).toBeNull();
    expect(screen.queryByRole("slider", { name: "Timeline" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Apply" })).toBeNull();
    expect(saved()).toBeUndefined();
  });

  it("plays a stretch once and stops on its last picture; the button plays it again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = await open();
      const second = `Next: ${LESSON.steps[1]!.short.en}`;
      await user.click(screen.getByRole("button", { name: second }));
      const picture = () => screen.getByTestId("lesson-picture").textContent!;
      const count = Number(/of (\d+)/.exec(picture())![1]);
      expect(count).toBeGreaterThan(1);
      expect(picture()).toBe(`Picture 1 of ${count}`);
      expect(screen.getByTestId("lesson-play")).toHaveTextContent("Pause");
      act(() => void vi.advanceTimersByTime(60_000));
      for (let k = 1; k < count; k++) act(() => void vi.advanceTimersByTime(1500));
      expect(picture()).toBe(`Picture ${count} of ${count}`);
      expect(screen.getByTestId("lesson-play")).toHaveTextContent("Play again");
      await user.click(screen.getByTestId("lesson-play"));
      expect(picture()).toBe(`Picture 1 of ${count}`);
    } finally {
      vi.useRealTimers();
    }
  });

  it("a question waits on the picture before, takes any answer, and explains it", async () => {
    await still(async () => {
      const { user } = await open({ "quick-sort": { step: ASK, done: false } });
      expect(screen.getByTestId("lesson-step")).toHaveTextContent(`Step ${ASK + 1} of`);
      const before = Number(screen.getByTestId("canvas-lesson").dataset.frame);
      expect(screen.getByTestId("lesson-next")).toBeDisabled();
      expect(screen.getByTestId("lesson-next")).toHaveTextContent("Pick an answer to go on");
      expect(screen.queryByTestId("lesson-after")).toBeNull();
      const wrong = QUESTION.options.findIndex((_, k) => k !== QUESTION.answer);
      await user.keyboard(String(wrong + 1));
      expect(Number(screen.getByTestId("canvas-lesson").dataset.frame)).toBeGreaterThan(before);
      expect(screen.getByTestId("lesson-after")).toHaveTextContent("Not quite.");
      expect(screen.getByRole("img", { name: "Right answer" }).closest("button")).toHaveTextContent(QUESTION.options[QUESTION.answer]!.en);
      expect(screen.getByRole("img", { name: "Your answer, not right" })).toBeInTheDocument();
      expect(screen.getByTestId("lesson-next")).toBeEnabled();
    });
  });

  it("goes on with Enter, moves the focus to the new title, and saves the farthest step", async () => {
    await still(async () => {
      const { user } = await open();
      act(() => (document.activeElement as HTMLElement | null)?.blur());
      await user.keyboard("{Enter}");
      expect(title()).toHaveTextContent(LESSON.steps[1]!.title.en);
      expect(title()).toHaveFocus();
      await waitFor(() => expect(saved()).toEqual({ "quick-sort": { step: 1, done: false } }));
      await user.click(screen.getByRole("button", { name: "Previous step" }));
      expect(title()).toHaveTextContent(LESSON.steps[0]!.title.en);
      expect(saved()).toEqual({ "quick-sort": { step: 1, done: false } });
    });
  });

  it("finishing it offers the full run and the quiz, marks the lesson, and never the topic as viewed", async () => {
    await still(async () => {
      const { user } = await open({ "quick-sort": { step: LAST, done: false } });
      await waitFor(() => expect(saved()).toEqual({ "quick-sort": { step: LAST, done: true } }));
      await user.click(screen.getByTestId("topic-name"));
      expect(within(await screen.findByRole("option", { name: /Quick Sort/ })).getByRole("img", { name: "Lesson done" })).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(screen.getByRole("tab", { name: "Lesson" })).toHaveAttribute("aria-selected", "true");
      await user.click(screen.getByTestId("lesson-quiz"));
      expect(await screen.findAllByTestId("quiz-question")).not.toHaveLength(0);
      await user.click(screen.getByRole("tab", { name: "Lesson" }));
      await user.click(screen.getByTestId("lesson-full-run"));
      expect(screen.getByRole("tab", { name: "Code" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByTestId("canvas-stage")).toBeInTheDocument();
      expect(vi.mocked(fake().api.setSetting).mock.calls.filter(([k]) => k === "learn.viewed")).toHaveLength(0);
    });
  });

  it("gives the full run back at its step, input and speed, and keeps the lesson's place", async () => {
    await still(async () => {
      const { user } = await open({ "quick-sort": { step: 0, done: true } });
      expect(screen.getByRole("tab", { name: "Code" })).toHaveAttribute("aria-selected", "true");
      await user.click(screen.getByRole("button", { name: "Your input" }));
      await user.click(await screen.findByRole("button", { name: "Reversed" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      await user.click(screen.getByRole("button", { name: "Step forward" }));
      await user.click(screen.getByRole("button", { name: "Step forward" }));
      await user.click(screen.getByRole("button", { name: "Speed: 1×" }));
      const label = screen.getByTestId("step-label").textContent;
      const values = screen.getByTestId("scene-fallback").textContent;
      await user.click(screen.getByRole("tab", { name: "Lesson" }));
      await user.click(screen.getByTestId("lesson-next"));
      expect(screen.queryByTestId("step-label")).toBeNull();
      await user.click(screen.getByRole("tab", { name: "Code" }));
      expect(screen.getByTestId("step-label").textContent).toBe(label);
      expect(screen.getByTestId("scene-fallback").textContent).toBe(values);
      expect(screen.getByRole("button", { name: "Speed: 2×" })).toBeInTheDocument();
      await user.click(screen.getByRole("tab", { name: "Lesson" }));
      expect(title()).toHaveTextContent(LESSON.steps[1]!.title.en);
    });
  });

  it("comparing closes the lesson player, not its progress; the tab ends the comparison", async () => {
    await still(async () => {
      const { user } = await open({ "quick-sort": { step: 2, done: false } });
      await user.click(screen.getByRole("button", { name: "Compare with" }));
      await user.click(await screen.findByRole("menuitem", { name: "Bubble Sort" }));
      expect(await screen.findByTestId("compare")).toBeInTheDocument();
      expect(screen.queryByTestId("lesson")).toBeNull();
      await user.click(screen.getByRole("tab", { name: "Lesson" }));
      expect(screen.queryByTestId("compare")).toBeNull();
      expect(title()).toHaveTextContent(LESSON.steps[2]!.title.en);
    });
  });

  it("with reduced motion, shows the last picture and steps by hand", async () => {
    await still(async () => {
      const { user } = await open({ "quick-sort": { step: 1, done: false } });
      const count = Number(/of (\d+)/.exec(screen.getByTestId("lesson-picture").textContent!)![1]);
      expect(screen.getByTestId("lesson-picture")).toHaveTextContent(`Picture ${count} of ${count}`);
      expect(screen.queryByTestId("lesson-play")).toBeNull();
      await user.click(screen.getByRole("button", { name: "Step back" }));
      expect(screen.getByTestId("lesson-picture")).toHaveTextContent(`Picture ${count - 1} of ${count}`);
      await user.keyboard("{ArrowRight}");
      expect(screen.getByTestId("lesson-picture")).toHaveTextContent(`Picture ${count} of ${count}`);
    });
  });

  it("speaks the content language, with the interface around it in its own", async () => {
    await fake().api.setSetting("ui_lang", "pt-BR");
    await fake().api.setSetting("content_lang", "es");
    renderApp("/learn/sorting/quick-sort");
    expect(await screen.findByRole("tab", { name: "Lição" })).toBeInTheDocument();
    expect(title()).toHaveTextContent(LESSON.steps[0]!.title.es);
    expect(screen.getByTestId("lesson-next")).toHaveTextContent(`Próximo: ${LESSON.steps[1]!.short.es}`);
  });
});

describe("the list of steps (ADR 0052)", () => {
  const fake = useFakeApi();
  const open = async (lesson?: { step: number; done: boolean }) => {
    if (lesson) await fake().api.setSetting("learn.lessons", { "quick-sort": lesson });
    const app = renderApp("/learn/sorting/quick-sort?tab=lesson");
    await screen.findByTestId("lesson");
    return app;
  };
  const step = (k: number) => document.querySelector<HTMLButtonElement>(`[data-lesson-step="${k}"]`)!;

  it("lists every step; one opens directly once it was reached, or when Next would open it", async () => {
    const { user } = await open({ step: 1, done: false });
    const list = screen.getByRole("list", { name: "Steps of the lesson" });
    for (const s of LESSON.steps) expect(within(list).getByText(s.title.en)).toBeInTheDocument();
    expect(title()).toHaveTextContent(LESSON.steps[1]!.title.en);
    const asks = LESSON.steps[1]!.predict !== undefined;
    expect(step(2).disabled).toBe(asks);
    expect(step(3)).toBeDisabled();
    await user.click(step(0));
    expect(title()).toHaveTextContent(LESSON.steps[0]!.title.en);
    expect(title()).toHaveFocus();
    expect(step(1)).toBeEnabled();
    expect(step(2)).toBeDisabled();
  });

  it("an unanswered question holds the later steps back, as it holds Next", async () => {
    const { user } = await open({ step: LAST, done: true });
    await user.click(step(ASK));
    for (let k = ASK + 1; k <= LAST; k++) expect(step(k)).toBeDisabled();
    await user.keyboard("1");
    for (let k = ASK + 1; k <= LAST; k++) expect(step(k)).toBeEnabled();
  });

  it("the speed and your own input are in the lesson's bar; the input leads to the full run", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Speed: 1×" }));
    expect(screen.getByRole("button", { name: "Speed: 2×" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Your input" }));
    expect(await screen.findByRole("dialog", { name: "Your input" })).toBeInTheDocument();
    expect(screen.getByTestId("canvas-stage")).toBeInTheDocument();
  });
});
