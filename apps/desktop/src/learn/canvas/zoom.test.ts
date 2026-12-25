// Zoom and pan: the page keeps the wheel until Ctrl is held or the scene was clicked.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Stage, type Pose, type Shot } from "@katabox/stage/canvas";
import { useFakeCanvas } from "@/test/fakeCanvas";
import { bindZoom, wheelFactor, wholeScene, zoomKey } from "./zoom";

const shot: Shot = { box: [-1, 9, -1, 1, 0, 1], flat: "top", yaw: 45, room: [0, 0, 0, 0], text: { fs: 0.5, at: "front" } };
const long: Shot = { ...shot, box: [-1, 80, -1, 1, 0, 1] };
const pose: Pose = { pieces: { a: { x: 0, y: 0 }, b: { x: 8, y: 0 } } };

describe("zoom and pan", () => {
  useFakeCanvas();
  let el: HTMLCanvasElement, s: Stage, off: () => void;
  const open = (of: Shot = shot) => {
    s?.destroy();
    off?.();
    s = new Stage(el, { theme: "paper", view: "2d", still: true, pad: [20, 20, 20, 20] });
    s.setShot(of);
    s.show(pose);
    off = bindZoom(el, s);
  };
  beforeEach(() => {
    el = document.createElement("canvas");
    el.tabIndex = -1;
    Object.defineProperties(el, { clientWidth: { value: 600 }, clientHeight: { value: 400 } });
    vi.spyOn(el, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 600, height: 400 } as DOMRect);
    document.body.append(el);
    open();
  });
  afterEach(() => {
    off();
    s.destroy();
    el.remove();
  });
  const wheel = (init: WheelEventInit = {}) => {
    const e = new WheelEvent("wheel", { deltaY: -120, clientX: 150, clientY: 200, cancelable: true, bubbles: true, ...init });
    el.dispatchEvent(e);
    return e.defaultPrevented;
  };
  const press = (key: string, init: KeyboardEventInit = {}, at: Element = document.body) => at.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }));

  it("the wheel scrolls the page; with Ctrl, or on a clicked scene, it zooms", () => {
    expect(wheel()).toBe(false);
    expect(s.reach.moved).toBe(false);
    expect(wheel({ ctrlKey: true })).toBe(true);
    expect(s.user.zoom).toBeGreaterThan(1.2);
    open();
    el.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 5, clientY: 5 }));
    el.dispatchEvent(new PointerEvent("pointerup"));
    expect(document.activeElement).toBe(el);
    expect(wheel()).toBe(true);
    press("Escape");
    expect(wheel()).toBe(false);
  });
  it("zooms at the pointer: the point under it stays there", () => {
    const at = (cam = s.camera()!) => [(150 - cam.ox) / cam.k, (200 - cam.oy) / cam.k];
    const before = at();
    wheel({ ctrlKey: true });
    at().forEach((v, k) => expect(v).toBeCloseTo(before[k]!, 6));
  });
  it("drags only when there is more to see", () => {
    const drag = () => {
      el.dispatchEvent(new PointerEvent("pointerdown", { button: 0, clientX: 300, clientY: 200 }));
      el.dispatchEvent(new PointerEvent("pointermove", { clientX: 260, clientY: 190 }));
      el.dispatchEvent(new PointerEvent("pointerup"));
    };
    drag();
    expect(s.user).toEqual({ zoom: 1, dx: 0, dy: 0 });
    press("+");
    const { dx, dy } = s.user;
    drag();
    expect([s.user.dx - dx, s.user.dy - dy]).toEqual([-40, -10]);
  });
  it("double-click zooms in there, and the next one goes back", () => {
    el.dispatchEvent(new MouseEvent("dblclick", { clientX: 150, clientY: 200 }));
    expect(s.user.zoom).toBeCloseTo(2);
    expect(s.reach).toMatchObject({ moved: true, whole: false });
    el.dispatchEvent(new MouseEvent("dblclick", { clientX: 150, clientY: 200 }));
    expect(s.reach).toMatchObject({ moved: false, whole: true });
  });
  it("0 shows a scene that is too long to read at once, and 0 again goes back to the readable size", () => {
    open(long);
    expect(s.reach).toEqual({ whole: false, moved: false, fits: false });
    press("0");
    expect(s.reach).toMatchObject({ whole: true, moved: true });
    wholeScene(s);
    expect(s.reach).toMatchObject({ whole: false, moved: false });
  });
  it("keys: + and - zoom, Shift and an arrow move, and typing is left alone", () => {
    press("+");
    expect(s.user.zoom).toBeCloseTo(1.35);
    const x = s.user.dx;
    press("ArrowRight", { shiftKey: true });
    expect(s.user.dx).toBe(x - 60);
    press("-");
    expect(s.user.zoom).toBeCloseTo(1);
    const field = document.body.appendChild(document.createElement("input"));
    press("+", {}, field);
    expect(s.user.zoom).toBeCloseTo(1);
    field.remove();
    expect(zoomKey({ key: "ArrowRight", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, target: null })).toBeNull();
    expect(zoomKey({ key: "0", ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, target: null })).toBeNull();
  });
  it("one notch of a mouse and a small pinch both move a little", () => {
    expect(wheelFactor({ deltaY: -120, deltaMode: 0, ctrlKey: false })).toBeCloseTo(1.27, 2);
    expect(wheelFactor({ deltaY: -3, deltaMode: 1, ctrlKey: false })).toBeCloseTo(1.1, 2);
    expect(wheelFactor({ deltaY: -4, deltaMode: 0, ctrlKey: true })).toBeCloseTo(1.04, 2);
  });
});
