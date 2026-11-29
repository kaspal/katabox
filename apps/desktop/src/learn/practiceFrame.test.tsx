// F6: a quiz question that names a step shows that frame above it; others look as before.
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import type { QuizQuestion } from "@/bindings";

vi.mock("@tanstack/react-router", () => ({ Link: (p: { children: unknown }) => p.children }));
const { PracticeTab } = await import("./panels/PracticeTab");

const q = (step: number | null): QuizQuestion => ({ prompt: `Q${step}`, options: ["a", "b"], answer: 0, explain: "", step });

describe("Practice frames", () => {
  it("draws the named step of the default trace, and nothing for questions without one", () => {
    render(<PracticeTab quiz={[q(2), q(null)]} topic="linear-search" input={[4, 9, 2, 7]} problems={[]} />);
    const frames = screen.getAllByTestId("quiz-frame");
    expect(frames).toHaveLength(1);
    expect(frames[0]!.getAttribute("data-step")).toBe("2");
    expect(frames[0]!.querySelector("[data-testid=topic-thumb]")?.getAttribute("data-step")).toBe("2");
  });
});
