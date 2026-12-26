// Small pictures: a still one is a bitmap, drawn once per theme and only when seen; the one
// told to play is the only live stage; motion off and reduced motion give a still picture.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import * as canvas from "@katabox/stage/canvas";
import { TRACERS } from "../tracers";
import { layoutFaults } from "../poses/testing";
import { artOf, subjectLoop } from "../poses/art";
import { SubjectArt } from "./SubjectArt";
import TopicThumb, { THUMB_STEP_MS } from "./TopicThumb";

const SUBJECTS = [...new Set(Object.values(TRACERS).map((d) => d.subject))];
const thumb = () => screen.getByTestId("topic-thumb");
const canvases = () => [...thumb().querySelectorAll("canvas")];

afterEach(() => {
  // Lets the queue of pictures end, which outlives a test.
  if (vi.isFakeTimers()) vi.runOnlyPendingTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("TopicThumb", () => {
  it("loops its steps while playing, on a live stage", () => {
    vi.useFakeTimers();
    render(<TopicThumb topic="linear-search" playing />);
    expect(thumb()).toHaveAttribute("data-playing", "true");
    expect(thumb()).toHaveAttribute("data-step", "0");
    expect(canvases()).toHaveLength(2);
    act(() => vi.advanceTimersByTime(THUMB_STEP_MS * 2 + 10));
    expect(thumb()).toHaveAttribute("data-step", "2");
  });

  it("stays still when not the one playing, on the given step, with no stage of its own", async () => {
    render(<TopicThumb topic="linear-search" frame={3} />);
    expect(thumb()).not.toHaveAttribute("data-playing");
    expect(thumb()).toHaveAttribute("data-step", "3");
    expect(canvases()).toHaveLength(1);
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toContain("|3|iso|paper|"));
  });

  it("does not loop with reduced motion (which motion off sets too)", () => {
    document.documentElement.classList.add("reduce-motion");
    render(<TopicThumb topic="linear-search" playing />);
    expect(thumb()).not.toHaveAttribute("data-playing");
    expect(canvases()).toHaveLength(1);
  });

  it("a scene drawn from above only is so here too, and an unknown topic is an empty box", async () => {
    const { rerender } = render(<TopicThumb topic="subsets" />);
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toContain("|2d|"));
    rerender(<TopicThumb topic="no-such-topic" />);
    expect(thumb()).not.toHaveAttribute("data-step");
  });
});

describe("drawing", () => {
  let see: (on: boolean) => void;
  beforeEach(() => {
    const seen: IntersectionObserverCallback[] = [];
    see = (on) => act(() => seen.forEach((f) => f([{ isIntersecting: on } as IntersectionObserverEntry], {} as IntersectionObserver)));
    vi.stubGlobal("IntersectionObserver", class {
      constructor(f: IntersectionObserverCallback) { seen.push(f); }
      observe() {}
      disconnect() {}
    });
  });

  it("nothing is traced or drawn before it is seen; then once, also for a second copy", async () => {
    const show = vi.spyOn(canvas.Stage.prototype, "show");
    const one = render(<TopicThumb topic="binary-search" />);
    await new Promise((r) => setTimeout(r, 30));
    expect(thumb()).not.toHaveAttribute("data-step");
    expect(show).not.toHaveBeenCalled();
    see(true);
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toBeTruthy());
    expect(show).toHaveBeenCalledTimes(1);
    one.unmount();
    render(<TopicThumb topic="binary-search" />);
    see(true);
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toBeTruthy());
    expect(show).toHaveBeenCalledTimes(1);
  });

  it("a new theme draws it again", async () => {
    render(<TopicThumb topic="binary-search" />);
    see(true);
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toContain("|paper|"));
    await act(async () => {
      document.documentElement.classList.add("dark");
      document.documentElement.dataset.theme = "ink";
    });
    await waitFor(() => expect(canvases()[0]!.dataset.drawn).toContain("|ink|"));
  });
});

describe("the subjects' pictures", () => {
  it.each(SUBJECTS)("%s has its own, whole in the card, still and in every beat of its loop", (subject) => {
    expect(Object.keys(artOf(subject).pose.pieces).length).toBeGreaterThan(2);
    const { scene, ms, still } = subjectLoop(subject);
    expect(ms.length).toBeGreaterThan(1);
    expect(still).toBeLessThan(ms.length);
    expect(layoutFaults(scene, ms.length, { w: 96, h: 72, pad: [8, 10, 8, 10] })).toEqual([]);
  });

  it("no two subjects look alike", () => {
    expect(new Set(SUBJECTS.map((s) => JSON.stringify(artOf(s).pose))).size).toBe(SUBJECTS.length);
  });

  it("moves only while its card is pointed at", () => {
    vi.useFakeTimers();
    const { container, rerender } = render(<SubjectArt subject="sorting" playing={false} />);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
    rerender(<SubjectArt subject="sorting" playing />);
    expect(container.querySelectorAll("canvas")).toHaveLength(2);
    rerender(<SubjectArt subject="sorting" playing={false} />);
    expect(container.querySelectorAll("canvas")).toHaveLength(1);
  });
});
