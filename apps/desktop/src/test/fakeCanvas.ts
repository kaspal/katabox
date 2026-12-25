// jsdom has no canvas: a 2D context that accepts everything, for tests that mount the canvas
// stage. `useFakeCanvas()` in a describe block or file puts it in place around each test.
import { afterEach, beforeEach } from "vitest";

const context = () => {
  const gradient = { addColorStop: () => {} };
  const store: Record<string | symbol, unknown> = { createLinearGradient: () => gradient, createRadialGradient: () => gradient, globalAlpha: 1 };
  return new Proxy(store, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
};
const real = HTMLCanvasElement.prototype.getContext;

export function useFakeCanvas() {
  beforeEach(() => {
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
      return ((this as unknown as { ctx?: unknown }).ctx ??= context());
    } as unknown as typeof real;
  });
  afterEach(() => void (HTMLCanvasElement.prototype.getContext = real));
}
