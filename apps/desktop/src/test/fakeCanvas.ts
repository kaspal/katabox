// jsdom has no canvas: a 2D context that accepts everything, one per canvas. `setup.ts` puts
// it in place for every test.
const context = () => {
  const gradient = { addColorStop: () => {} };
  const store: Record<string | symbol, unknown> = { createLinearGradient: () => gradient, createRadialGradient: () => gradient, globalAlpha: 1 };
  return new Proxy(store, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });
};

export function fakeContext(this: HTMLCanvasElement) {
  return ((this as unknown as { ctx?: unknown }).ctx ??= context());
}
