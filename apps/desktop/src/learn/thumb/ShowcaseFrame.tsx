// The large picture of a topic (ADR 0052): its real scene, with its labels, on the floor. It
// plays once when it appears or another topic is chosen, and rests on its last picture (or
// on the saved step); under the pointer or on focus it plays again. Reduced motion shows the
// last picture. What lies on it carries `data-keep`, and what fills its left side
// `data-side`: the scene keeps clear of both.
//
// The frame and what lies on it show at once; the scene comes with the Learn engine, which
// the first pages load after themselves (`LazyShowcase`).
import { lazy, Suspense, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";

type Picture = {
  topic: string;
  /** The input that was watched; else the topic's first case. */
  input?: number[];
  /** The saved step: the picture ends there. */
  frame?: number;
  /** Another picture moves now: at most one does. */
  hold?: boolean;
};
export type ShowcaseProps = Picture & { className?: string; children?: ReactNode };
export type SceneProps = Picture & {
  box: RefObject<HTMLDivElement | null>;
  /** Counts how often it was asked to play again. */
  again: number;
  onShow: (now: { step: number; playing: boolean } | null) => void;
};

export function ShowcaseFrame({ Scene, className, children, ...picture }: ShowcaseProps & { Scene: ComponentType<SceneProps> }) {
  // The scene measures the box, so it comes once the box is there.
  const box = useRef<HTMLDivElement>(null), [ready, setReady] = useState(false);
  useLayoutEffect(() => setReady(true), []);
  const [again, setAgain] = useState(0), [now, setNow] = useState<{ step: number; playing: boolean } | null>(null);
  const ask = () => setAgain((x) => x + 1);
  return (
    <div ref={box} onPointerEnter={ask} onFocus={ask} className={cn("relative overflow-hidden", className)} data-testid="showcase" data-topic={picture.topic} data-step={now?.step} data-playing={now?.playing || undefined}>
      {/* A picture, not a stage to work with: no zoom, no keys; the words beside it say it. */}
      <div aria-hidden inert className="pointer-events-none absolute inset-0">
        <Suspense>{ready && <Scene {...picture} box={box} again={again} onShow={setNow} />}</Suspense>
      </div>
      {children}
    </div>
  );
}

const LazyScene = lazy(() => import("./ShowcaseScene"));
export const LazyShowcase = (props: ShowcaseProps) => <ShowcaseFrame {...props} Scene={LazyScene} />;
