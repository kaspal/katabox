// The canvas under the map's buttons: a picture, so it takes no pointer and no keys.
import { useRef } from "react";
import type { Pose, Stage } from "@katabox/stage/canvas";
import { CanvasScene, type Space } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useCanvasTheme";
import { useReducedMotion } from "@/learn/engine/media";
import type { Scene } from "@/learn/poses/common";
import { usePainted } from "@/lib/usePainted";
import { cn } from "@/lib/utils";

const NOTHING: never[] = [];
/** Every building grows where it stands, and the camera moves with it. */
const straight = (_: Pose | null, to: Pose) => to;

export default function MapCanvas({ scene, pad, near }: { scene: Scene; pad: Space["pad"]; /** One place fills the view: its neighbours fade out above the bar below. */ near: boolean }) {
  const stage = useRef<Stage | null>(null), theme = useCanvasTheme(), still = useReducedMotion(), painted = usePainted();
  return (
    <div aria-hidden inert className={cn("pointer-events-none absolute inset-0", near && "[mask-image:linear-gradient(to_top,transparent_66px,black_120px)]")} data-testid="map-canvas">
      {painted && <CanvasScene stage={stage} scene={scene} index={0} theme={theme} view="iso" still={still} label="" way={straight} goesOn pad={pad} keepOut={NOTHING} />}
    </div>
  );
}
