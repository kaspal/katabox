// The scene and the "whole scene" button on it (ADR 0049), with a layout, which jsdom does not
// have: the button takes room, so the scene may shrink for it, and that must come to rest.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { defaultInput, POSED, sceneIn } from "../poses/testing";
import { StageBox } from "./StageBox";

let w = 0, h = 0;
const own = { w: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth")!, h: Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight")! };
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => w });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => h });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute("data-keep") ? new DOMRect(w - 38, 6, 32, 32) : new DOMRect(0, 0, w, h);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(HTMLElement.prototype, "clientWidth", own.w);
  Object.defineProperty(HTMLElement.prototype, "clientHeight", own.h);
});

describe("a small stage", () => {
  it.each(["iso", "2d"] as const)("comes to rest for every topic at every width of the Practice tab (%s)", (view) => {
    let needed = 0;
    for (const def of POSED) {
      const scene = sceneIn("en", def, def.trace(defaultInput(def)));
      for ([w, h] of [[300, 208], [376, 208], [520, 208]] as const) {
        const { unmount } = render(<StageBox small scene={scene} index={0} theme="paper" view={scene.shot.only2d ? "2d" : view} still label={def.id} />);
        const button = screen.queryByTestId("whole-scene");
        if (button?.hasAttribute("data-keep")) needed++;
        unmount();
      }
    }
    // Some scenes do need the button here, or this would test nothing.
    expect(needed).toBeGreaterThan(5);
  });
});
