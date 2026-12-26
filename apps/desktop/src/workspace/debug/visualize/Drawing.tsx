// One variable on the canvas stage (ADR 0049): the pose of the current stop, moved to from
// the last one. A step moves, a jump cuts, and a fast stepper always goes on from what is on
// screen. The size it is drawn at stays while the value only changes a little (`settle`).
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Pose, Stage } from "@katabox/stage/canvas";
import { CanvasScene, type Reach } from "@/learn/canvas/CanvasScene";
import { useCanvasTheme } from "@/learn/canvas/useNewGraphics";
import { useReducedMotion } from "@/learn/engine/media";
import { enter, travel } from "@/learn/poses/travel";
import { cn } from "@/lib/utils";
import type { Changes } from "@/workspace/debug/visualize/diff";
import { PANES, type Pane } from "@/workspace/debug/visualize/panes";
import { VIZ_PAD, heightFor, vizScene, type DrawnModel, type Extent, type VizScene } from "@/workspace/debug/visualize/poses";

/** How the drawings of a pane are shown, and the stages in it for the zoom buttons. */
export type DrawContext = {
  pane: Pane;
  view: "iso" | "2d";
  /** Not a step but a jump: show it at once. */
  cut: boolean;
  /** Behind the wide view: kept up to date, nothing moves. */
  asleep?: boolean;
  stages?: Set<Stage>;
};
export const Draw = createContext<DrawContext>({ pane: "panel", view: "2d", cut: false });

/** Trees and graphs shift as a whole when they grow: straight there, without small jumps. */
const straight = (from: Pose | null, to: Pose) => (from ? to : enter(to));
const NOTHING: never[] = [];

/** The whole text of a cut value under the pointer, as the browser's own tooltip. */
function fullTextAt(s: Stage, full: VizScene["full"], x: number, y: number): string {
  const cam = s.camera();
  if (!cam) return "";
  for (const [id, text] of full) {
    const p = s.motion.solids.get(id);
    if (!p) continue;
    const [cx, cy] = cam.project(p.x, p.y, p.z + p.h / 2);
    if (Math.abs(x - cx) < (p.w / 2) * cam.k && Math.abs(y - cy) < 0.5 * cam.k) return text;
  }
  return "";
}

export function Drawing({ m, changes, label, fill, stage, onReach }: { m: DrawnModel; changes: Changes; label: string; /** Take the whole pane. */ fill?: boolean; stage: React.RefObject<Stage | null>; onReach: (r: Reach) => void }) {
  const { t } = useTranslation();
  const { pane, view, cut, asleep, stages } = useContext(Draw);
  const { kmax, least, most } = PANES[pane];
  const theme = useCanvasTheme(), still = useReducedMotion() || asleep === true;
  const box = useRef<HTMLDivElement>(null), last = useRef<{ kind: string; extent: Extent } | null>(null);
  const end = t("debug.visualize.end");
  const scene = useMemo(() => {
    const s = vizScene(m, { end }, changes, last.current?.kind === m.kind ? last.current.extent : undefined, kmax);
    last.current = { kind: m.kind, extent: s.extent };
    return s;
  }, [m, changes, end, kmax]);
  const [room, setRoom] = useState({ w: 0, most: most as number });
  useLayoutEffect(() => {
    const read = () => {
      const w = box.current?.clientWidth ?? 0, high = pane === "panel" ? most : Math.min(most, Math.round(window.innerHeight * 0.6));
      if (w) setRoom((was) => (was.w === w && was.most === high ? was : { w, most: high }));
    };
    read();
    window.addEventListener("resize", read);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    if (box.current) ro?.observe(box.current);
    return () => {
      window.removeEventListener("resize", read);
      ro?.disconnect();
    };
  }, [most, pane]);
  const height = useMemo(() => (fill ? undefined : heightFor(scene, room.w || 600, least, room.most)), [scene, room, least, fill]);
  // The stage is made in the canvas's own layout effect, before this one.
  useEffect(() => {
    const s = stage.current;
    if (!s || !stages) return;
    stages.add(s);
    return () => void stages.delete(s);
  }, [stages, stage]);
  return (
    <div
      ref={box}
      className={cn("relative overflow-hidden rounded-xl border bg-background", fill && "min-h-40 flex-1")}
      style={{ height }}
      onPointerMove={(e) => {
        const s = stage.current, el = e.currentTarget;
        if (!s) return;
        const r = el.getBoundingClientRect(), text = scene.full.size ? fullTextAt(s, scene.full, e.clientX - r.left, e.clientY - r.top) : "";
        if (el.title !== text) el.title = text;
      }}
      data-testid="drawing"
    >
      <CanvasScene
        stage={stage}
        scene={scene}
        index={0}
        theme={theme}
        view={view}
        still={still}
        label={label}
        pace={1.25}
        goesOn
        cut={cut}
        way={m.kind === "linked" || m.kind === "set" ? travel : straight}
        pad={VIZ_PAD}
        keepOut={NOTHING}
        onReach={onReach}
      />
    </div>
  );
}
