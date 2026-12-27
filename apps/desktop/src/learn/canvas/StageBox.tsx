// The scene with the controls that lie on it. Their real places are measured, so the scene
// and its labels keep clear of them. Used by the topic page and its Lesson tab.
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Rect, Stage } from "@katabox/stage/canvas";
import { cn } from "@/lib/utils";
import { CanvasScene, type CanvasSceneProps, type Reach, type Space } from "./CanvasScene";
import { SOFT } from "./look";
import { wholeScene } from "./zoom";

const PAD: Space["pad"] = [24, 24, 24, 24], SMALL_PAD: Space["pad"] = [10, 12, 10, 12];

/** Air between the scene and what lies along an edge. */
const EDGE = 10;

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

type Props = CanvasSceneProps & { /** Along the whole top or bottom: the scene stays between them, its floor goes on under them. */ top?: ReactNode; bottom?: ReactNode; topLeft?: ReactNode; topRight?: ReactNode; bottomLeft?: ReactNode; bottomRight?: ReactNode; className?: string; /** A little picture: less air around it, and the "whole scene" button is an icon. */ small?: boolean };

export function StageBox({ top, bottom, topLeft, topRight, bottomLeft, bottomRight, className, small = false, ...scene }: Props) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [reach, setReach] = useState<Reach>({ whole: true, moved: false, fits: true });
  const words = reach.whole ? t("learn.stage.follow") : t("learn.stage.whole");
  // Once a scene has not fitted at this size, the button keeps its place there. Otherwise the
  // scene would shrink for the button, fit, lose the button, grow again, and never end.
  const [size, setSize] = useState("");
  const [tight, setTight] = useState<{ scene: unknown; size: string } | null>(null);
  const sizeOf = (el: HTMLElement) => `${el.clientWidth}x${el.clientHeight}`;
  const reserved = !reach.fits || (tight !== null && tight.size === size && (scene.goesOn || tight.scene === scene.scene));
  const shown = !reach.whole || reach.moved;
  const onReach = (r: Reach) => {
    if (!r.fits && box.current) {
      const at = sizeOf(box.current);
      setTight((was) => (was?.scene === scene.scene && was.size === at ? was : { scene: scene.scene, size: at }));
    }
    setReach((was) => (was.whole === r.whole && was.moved === r.moved && was.fits === r.fits ? was : r));
  };
  const [keepOut, setKeepOut] = useState<Rect[]>([]);
  // How much of the box the bars along its edges take.
  const [edges, setEdges] = useState<[number, number]>([0, 0]);
  const topRef = useRef<HTMLDivElement>(null), bottomRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => {
      if (!el.getBoundingClientRect().width) return;
      setSize(sizeOf(el));
      const above = Math.ceil(topRef.current?.getBoundingClientRect().height ?? 0), below = Math.ceil(bottomRef.current?.getBoundingClientRect().height ?? 0);
      setEdges((was) => (was[0] === above && was[1] === below ? was : [above, below]));
      const next = measureKeepOut(el);
      setKeepOut((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    el.querySelectorAll("[data-keep], [data-edge]").forEach((k) => ro.observe(k));
    return () => ro.disconnect();
  }, [!!top, !!bottom, edges, !!topLeft, !!topRight, !!bottomLeft, !!bottomRight, reach.whole, shown, reserved]);
  const pad: Space["pad"] = small ? SMALL_PAD : [edges[0] ? edges[0] + EDGE : PAD[0], PAD[1], edges[1] ? edges[1] + EDGE : PAD[2], PAD[3]];
  const under = edges[0] ? edges[0] + 8 : undefined, over = edges[1] ? edges[1] + 8 : undefined;
  return (
    <div ref={box} className={cn("relative overflow-hidden", className)} data-testid="stage-box">
      <CanvasScene {...scene} stage={stage} onReach={onReach} pad={pad} keepOut={keepOut} />
      {top && (
        <div ref={topRef} data-edge="top" className="pointer-events-none absolute inset-x-0 top-0 z-10 [&_:is(button,a,span,[role=radiogroup])]:pointer-events-auto">
          {top}
        </div>
      )}
      {topLeft && (
        <div data-keep className="pointer-events-none absolute top-4 left-6">
          {topLeft}
        </div>
      )}
      <div style={{ top: under }} className={cn("absolute flex items-center gap-2", small ? "top-1.5 right-1.5" : "top-3.5 right-5")}>
        {/* Only the scene that never fits has to keep clear of it: for the others it comes and
            goes with the zoom, and the scene must not move for it. */}
        {(shown || reserved) && (
          <button type="button" aria-keyshortcuts="0" onClick={() => stage.current && wholeScene(stage.current)} {...(reserved ? { "data-keep": true } : {})} className={cn(!shown && "invisible", "flex items-center gap-2 bg-popover text-sm font-semibold hover:bg-accent", small ? "size-8 justify-center rounded-lg" : "h-11 rounded-2xl px-3.5", SOFT)} title={small ? words : undefined} aria-label={small ? words : undefined} data-testid="whole-scene">
            {reach.whole ? <Minimize2 aria-hidden className="size-4" /> : <Maximize2 aria-hidden className="size-4" />}
            {!small && words}
          </button>
        )}
        {topRight && <div data-keep>{topRight}</div>}
      </div>
      {bottomRight && (
        <div data-keep style={{ bottom: over }} className="absolute right-5 bottom-4">
          {bottomRight}
        </div>
      )}
      {bottomLeft && (
        <div data-keep style={{ bottom: over }} className="absolute bottom-4 left-5">
          {bottomLeft}
        </div>
      )}
      {bottom && (
        <div ref={bottomRef} data-edge="bottom" className="absolute inset-x-0 bottom-0 z-10">
          {bottom}
        </div>
      )}
    </div>
  );
}
