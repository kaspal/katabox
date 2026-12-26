// The scene with the controls that lie on it. Their real places are measured, so the scene
// and its labels keep clear of them. Used by the topic page; the Lesson tab will use it too.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Rect } from "@katabox/stage/canvas";
import { cn } from "@/lib/utils";
import { CanvasScene, type CanvasSceneProps, type Space } from "./CanvasScene";

const PAD: Space["pad"] = [24, 24, 24, 24];

/** Where the controls lie, in px from the box's corner. */
export function measureKeepOut(box: HTMLElement): Rect[] {
  const o = box.getBoundingClientRect();
  return [...box.querySelectorAll<HTMLElement>("[data-keep]")]
    .map((k): Rect => {
      const r = k.getBoundingClientRect();
      // Rounded up, so inputs with a little more to count keep the same picture.
      return { x: Math.round(r.left - o.left), y: Math.round(r.top - o.top), w: Math.ceil(r.width / 16) * 16, h: Math.ceil(r.height) };
    })
    .filter((r) => r.w > 0 && r.h > 0);
}

type Props = CanvasSceneProps & { topLeft?: ReactNode; topRight?: ReactNode; bottomLeft?: ReactNode; bottomRight?: ReactNode; className?: string };

export function StageBox({ topLeft, topRight, bottomLeft, bottomRight, className, ...scene }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [keepOut, setKeepOut] = useState<Rect[]>([]);
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => {
      if (!el.getBoundingClientRect().width) return;
      const next = measureKeepOut(el);
      setKeepOut((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.querySelectorAll("[data-keep]").forEach((k) => ro.observe(k));
    return () => ro.disconnect();
  }, [!!topLeft, !!topRight, !!bottomLeft, !!bottomRight]);
  return (
    <div ref={box} className={cn("relative overflow-hidden", className)} data-testid="stage-box">
      <CanvasScene {...scene} pad={PAD} keepOut={keepOut} />
      {topLeft && (
        <div data-keep className="pointer-events-none absolute top-4 left-6">
          {topLeft}
        </div>
      )}
      {topRight && (
        <div data-keep className="absolute top-3.5 right-5">
          {topRight}
        </div>
      )}
      {bottomRight && (
        <div data-keep className="absolute right-5 bottom-4">
          {bottomRight}
        </div>
      )}
      {bottomLeft && (
        <div data-keep className="absolute bottom-4 left-5">
          {bottomLeft}
        </div>
      )}
    </div>
  );
}
