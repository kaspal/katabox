// Zoom and pan with the mouse, the trackpad and the keys. The wheel scrolls the page until
// Ctrl is held (a trackpad pinch arrives like that) or the scene was clicked; Escape or a
// click elsewhere gives the wheel back to the page.
import { STILL, type Stage } from "@katabox/stage/canvas";
import { OWNS_KEYS } from "../engine/keys";

/** How much one wheel event zooms. A pinch sends many small ones, a mouse few large ones. */
export function wheelFactor(e: Pick<WheelEvent, "deltaY" | "deltaMode" | "ctrlKey">): number {
  const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  const d = Math.max(-120, Math.min(120, px));
  return Math.exp(-d * (e.ctrlKey && Math.abs(d) < 40 ? 0.01 : 0.002));
}

export type ZoomKey = "in" | "out" | "whole" | "left" | "right" | "up" | "down";
export function zoomKey(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "target">): ZoomKey | null {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.target instanceof Element && e.target.closest(OWNS_KEYS)) return null;
  if (e.key === "+" || e.key === "=") return "in";
  if (e.key === "-") return "out";
  if (e.key === "0") return "whole";
  if (!e.shiftKey) return null;
  return ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" } as const)[e.key] ?? null;
}

/** Everything in view, or back to the size where the text reads. */
export function wholeScene(s: Stage) {
  s.glideTo(s.reach.whole ? STILL : s.overview);
}

export function bindZoom(el: HTMLCanvasElement, s: Stage): () => void {
  const at = (e: MouseEvent): [number, number] => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  const canPan = () => s.reach.moved || !s.reach.whole;
  const cursor = (held = false) => void (el.style.cursor = canPan() ? (held ? "grabbing" : "grab") : "");
  const wheel = (e: WheelEvent) => {
    if (!e.ctrlKey && document.activeElement !== el) return;
    e.preventDefault();
    const p = at(e);
    s.pinch(wheelFactor(e), p, p);
    cursor();
  };
  let from: [number, number] | null = null;
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    el.focus({ preventScroll: true });
    if (!canPan()) return;
    from = at(e);
    el.setPointerCapture?.(e.pointerId);
    cursor(true);
  };
  const move = (e: PointerEvent) => {
    if (!from) return cursor();
    const [x, y] = at(e);
    s.setUser({ ...s.user, dx: s.user.dx + x - from[0], dy: s.user.dy + y - from[1] });
    from = [x, y];
  };
  const up = () => {
    from = null;
    cursor();
  };
  const twice = (e: MouseEvent) => {
    const p = at(e);
    s.glideTo(s.reach.moved ? STILL : (s.aim(2, p, p) ?? STILL));
  };
  const key = (e: KeyboardEvent) => {
    // Behind a dialog or the wide view of the debugger: keep it as it was left.
    if (el.closest('[inert], [aria-hidden="true"]')) return;
    if (e.key === "Escape" && document.activeElement === el) return el.blur();
    const k = zoomKey(e);
    if (!k) return;
    const step = 60, r = el.getBoundingClientRect(), mid: [number, number] = [r.width / 2, r.height / 2];
    if (k === "whole") wholeScene(s);
    else if (k === "in" || k === "out") s.glideTo(s.aim(k === "in" ? 1.35 : 1 / 1.35, mid, mid) ?? STILL);
    else if (!canPan()) return;
    else s.setUser({ ...s.user, dx: s.user.dx + (k === "left" ? step : k === "right" ? -step : 0), dy: s.user.dy + (k === "up" ? step : k === "down" ? -step : 0) });
    e.preventDefault();
  };
  el.addEventListener("wheel", wheel, { passive: false });
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("dblclick", twice);
  window.addEventListener("keydown", key);
  return () => {
    el.removeEventListener("wheel", wheel);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    el.removeEventListener("dblclick", twice);
    window.removeEventListener("keydown", key);
  };
}
