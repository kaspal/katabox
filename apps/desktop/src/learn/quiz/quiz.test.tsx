// The scene of each quiz question: the moment it asks about, and the next step once the right
// answer is given. A wrong answer moves nothing, because the question can be tried again.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type { QuizQuestion } from "@/bindings";
import { PracticeTab } from "../panels/PracticeTab";
import { ANSWER_MS } from "./QuizScene";

vi.mock("@tanstack/react-router", () => ({ Link: (p: { children: unknown }) => p.children }));

const q = (step: number | null, k = 0): QuizQuestion => ({ prompt: `Question ${k}`, options: ["right", "wrong"], answer: 0, explain: "Because.", step });
const frame = (k = 0) => screen.getAllByTestId("quiz-frame")[k]!;
const step = (k = 0) => Number(frame(k).dataset.step);
const answer = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const open = (...quiz: QuizQuestion[]) => render(<PracticeTab quiz={quiz} topic="linear-search" input={[4, 9, 2, 7]} problems={[]} view="2d" />);

describe("quiz scenes", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
  });

  it("every question about a moment has a scene that says what it shows", () => {
    open(q(2), q(0, 1));
    expect([step(0), step(1)]).toEqual([2, 0]);
    for (const k of [0, 1]) expect(within(frame(k)).getByRole("img")).toHaveAccessibleName(/^Values in order: \d/);
  });

  it("the right answer plays the next step, a wrong one does not", () => {
    open(q(2));
    answer("wrong");
    wait(ANSWER_MS * 4);
    expect(step()).toBe(2);
    answer("Try again");
    answer("right");
    expect(step()).toBe(2);
    wait(ANSWER_MS + 10);
    expect(step()).toBe(3);
  });

  it("a question about no moment has no scene, before and after its answer", () => {
    open(q(null), q(3, 1));
    expect(screen.getAllByTestId("quiz-frame")).toHaveLength(1);
    expect(step()).toBe(3);
    fireEvent.click(screen.getAllByRole("button", { name: "right" })[0]!);
    wait(ANSWER_MS * 4);
    expect(screen.getByRole("status")).toHaveTextContent("Because.");
    expect(screen.getAllByTestId("quiz-frame")).toHaveLength(1);
    expect(step()).toBe(3);
  });

  it("the last step has no next one, and a step past the end is the last", () => {
    open(q(9999));
    const last = step();
    expect(last).toBeLessThan(9999);
    answer("right");
    wait(ANSWER_MS + 10);
    expect(step()).toBe(last);
  });
});
