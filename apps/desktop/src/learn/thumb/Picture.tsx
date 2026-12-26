// A small picture of a scene: a bitmap, drawn when it is first seen, and a live stage only
// while it moves. The caller makes sure that at most one moves at a time.
import { useLayoutEffect, useRef, useState } from "react";
import type { Stage } from "@katabox/stage/canvas";
import { cn } from "@/lib/utils";
import { CanvasScene } from "../canvas/CanvasScene";
import { useCanvasTheme } from "../canvas/useCanvasTheme";
import type { Scene } from "../poses/common";
import { paint, THUMB_PAD, type PictureOf } from "./bitmaps";
import { useSeen } from "./useSeen";

const NOTHING: never[] = [];

export function Picture({ of, moving, className }: { /** Nothing yet: an empty box. */ of: PictureOf | null; /** The scene and step to show while it moves. */ moving?: { scene: Scene; index: number; pace: number } | null; className?: string }) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null);
  const seen = useSeen(box), theme = useCanvasTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { w, h } = size;
  useLayoutEffect(() => {
    if (of && seen && w && h && cv.current) return paint(cv.current, of, theme, w, h);
    // `of` is new each time; its key says whether the picture is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [of?.key, of?.index, of?.view, seen, theme, w, h]);
  return (
    <div ref={box} aria-hidden inert className={cn("pointer-events-none relative overflow-hidden", className)}>
      <canvas ref={cv} className={cn("absolute inset-0 block size-full", moving && "invisible")} />
      {moving && of && <CanvasScene stage={stage} scene={moving.scene} index={moving.index} theme={theme} view={of.view} still={false} bare label="" pace={moving.pace} pad={THUMB_PAD} keepOut={NOTHING} />}
    </div>
  );
}
