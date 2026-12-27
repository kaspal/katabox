// The large picture on the Learn pages: it plays once, rests, plays again when asked, and
// shows only its last picture when motion is reduced.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useFakeApi } from "@/test/mockApi";
import Showcase from "./Showcase";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
const renderWith = (ui: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

const box = () => screen.getByTestId("showcase");
const step = () => Number(box().dataset.step);
const wait = (ms: number) => { for (let k = 0; k < ms; k += 800) act(() => vi.advanceTimersByTime(800)); };

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.runOnlyPendingTimers();
  vi.useRealTimers();
});

describe("Showcase", () => {
  useFakeApi();
  it("plays once, rests on the last picture, and plays again under the pointer", () => {
    renderWith(<Showcase topic="linear-search" />);
    expect(step()).toBe(0);
    expect(box()).toHaveAttribute("data-playing", "true");
    wait(40_000);
    const end = step();
    expect(end).toBeGreaterThan(1);
    expect(box()).not.toHaveAttribute("data-playing");
    wait(8_000);
    expect(step()).toBe(end);
    fireEvent.pointerEnter(box());
    expect(step()).toBe(0);
    wait(40_000);
    expect(step()).toBe(end);
  });

  it("ends on the saved step", () => {
    renderWith(<Showcase topic="linear-search" frame={2} />);
    wait(40_000);
    expect(step()).toBe(2);
  });

  it("stands still while another picture moves", () => {
    renderWith(<Showcase topic="linear-search" hold />);
    wait(8_000);
    expect(step()).toBe(0);
    expect(box()).not.toHaveAttribute("data-playing");
  });

  it("shows only the last picture with reduced motion", () => {
    document.documentElement.classList.add("reduce-motion");
    renderWith(<Showcase topic="linear-search" />);
    const end = step();
    expect(end).toBeGreaterThan(1);
    fireEvent.pointerEnter(box());
    wait(8_000);
    expect(step()).toBe(end);
    expect(box()).not.toHaveAttribute("data-playing");
  });
});
