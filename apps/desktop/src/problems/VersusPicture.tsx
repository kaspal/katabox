// What a test expected and what your code returned, one row under the other (ADR 0052). The
// words beside it say the same; nothing is run for it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Stage } from "@katabox/stage/canvas";
import type { JsonValue } from "@/bindings";
import { CanvasScene, type Space } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useCanvasTheme";
import { useTopicView } from "@/learn/canvas/useTopicView";
import { useReducedMotion } from "@/learn/engine/media";
import { cn } from "@/lib/utils";
import { versusOf, type VersusMark } from "./example";

const PAD: Space["pad"] = [16, 16, 16, 16];
const NOTHING: never[] = [];

export function VersusPicture({ returns, expected, actual, mark, className }: { returns: string; expected: JsonValue; actual: JsonValue; mark: VersusMark; className?: string }) {
  const { t } = useTranslation();
  const box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null);
  const theme = useCanvasTheme(), still = useReducedMotion(), [view] = useTopicView("");
  const [size, setSize] = useState({ w: 690, h: 280 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => el.clientWidth > 0 && setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const key = JSON.stringify([returns, expected, actual, mark]);
  const scene = useMemo(
    () =>
      versusOf(returns, expected, actual, { expected: t("results.picture.expected"), yours: t("results.picture.yours"), shouldBe: (value) => t("results.picture.shouldBe", { value }), extra: t("results.picture.extra"), missing: t("results.picture.missing") }, { ...size, pad: PAD }, mark),
    // The values by what they say: a new report may hold the same ones.
    [key, size, t],
  );
  // First what was expected, then yours.
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    const id = window.setTimeout(() => setStep(1), 500);
    return () => window.clearTimeout(id);
  }, [key]);
  return (
    <div className={cn("relative flex-none overflow-hidden", scene ? className : "h-0")} aria-hidden data-testid="versus-picture" data-drawn={scene ? "" : undefined}>
      <div ref={box} className={cn("invisible absolute inset-x-0 top-0", className)} />
      {scene && (
        <div inert className="pointer-events-none absolute inset-0">
          <CanvasScene key={key} stage={stage} scene={scene} index={still ? 1 : step} theme={theme} view={view} still={still} label="" pad={PAD} keepOut={NOTHING} />
        </div>
      )}
    </div>
  );
}
