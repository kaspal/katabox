// F5: Continue keeps the input its step belongs to; the mastery map has an Iso view.
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { parseLast } from "@/learn/engine/progress";
import TopicThumb from "@/learn/thumb/TopicThumb";

describe("learn.last with its input", () => {
  it("keeps a numeric input, drops a bad or huge one, and reads old saves", () => {
    expect(parseLast({ subject: "s", topic: "t", step: 3, total: 9, input: [5, 1, 4] })).toEqual({
      subject: "s",
      topic: "t",
      step: 3,
      total: 9,
      input: [5, 1, 4],
    });
    expect(parseLast({ subject: "s", topic: "t", step: 3, total: 9, input: ["x"] })?.input).toBeUndefined();
    expect(parseLast({ subject: "s", topic: "t", step: 3, total: 9, input: Array(300).fill(1) })?.input).toBeUndefined();
    expect(parseLast({ subject: "s", topic: "t", step: 3, total: 9 })).toEqual({ subject: "s", topic: "t", step: 3, total: 9 });
  });

  it("the Continue frame traces the saved input", () => {
    render(<TopicThumb topic="linear-search" input={[4, 9, 2]} frame={99} />);
    // Three values give a short trace: frame 99 clamps to its last step, not the default input's.
    const step = Number(screen.getByTestId("topic-thumb").getAttribute("data-step"));
    expect(step).toBeLessThan(8);
  });
});
