// Live thumbnails (Stage K4): only the one told to play loops; motion off and reduced motion
// give a still frame; a saved place is shown frozen.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import TopicThumb, { THUMB_STEP_MS } from "./TopicThumb";

afterEach(() => {
  vi.useRealTimers();
  document.documentElement.classList.remove("motion-off", "reduce-motion");
});

describe("TopicThumb", () => {
  it("loops its steps while playing", () => {
    vi.useFakeTimers();
    render(<TopicThumb topic="linear-search" playing />);
    const thumb = screen.getByTestId("topic-thumb");
    expect(thumb).toHaveAttribute("data-playing", "true");
    expect(thumb).toHaveAttribute("data-step", "0");
    act(() => vi.advanceTimersByTime(THUMB_STEP_MS * 2 + 10));
    expect(thumb).toHaveAttribute("data-step", "2");
  });

  it("stays still when not the one playing, on the given frame", () => {
    render(<TopicThumb topic="linear-search" frame={3} />);
    const thumb = screen.getByTestId("topic-thumb");
    expect(thumb).not.toHaveAttribute("data-playing");
    expect(thumb).toHaveAttribute("data-step", "3");
  });

  it("does not loop with motion off", () => {
    document.documentElement.classList.add("motion-off", "reduce-motion");
    render(<TopicThumb topic="linear-search" playing />);
    expect(screen.getByTestId("topic-thumb")).not.toHaveAttribute("data-playing");
  });
});
