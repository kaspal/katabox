// Compare mode (ADR 0029, 0049): the current topic and a partner from the same subject side
// by side on one input, each with its scene, colours, counters and narration, under one shared
// player and input. The shorter run waits on its last step, marked "Finished". Nothing here
// marks a topic viewed or saves the Continue position.
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, X } from "lucide-react";
import type { ThemeName } from "@katabox/stage/canvas";
import type { LearnInput } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Narration, PlayerRow, TopicScene, YourInput } from "./canvas/CanvasStage";
import { PACE } from "./canvas/pace";
import type { TopicView } from "./canvas/useTopicView";
import { ViewSwitch } from "./canvas/ViewSwitch";
import { paneStep, useCompareTrace } from "./engine/compare";
import { playerKeyAction } from "./engine/keys";
import type { TracerDef } from "./engine/types";
import { usePlayer, type Speed } from "./engine/usePlayer";

export function CompareView({
  a,
  b,
  titles,
  initial,
  input,
  presets,
  speed,
  onSpeed,
  onExit,
  theme,
  view,
  onView,
  narrow,
  header,
}: {
  a: TracerDef;
  b: TracerDef;
  titles: [string, string];
  initial: number[];
  input: LearnInput;
  presets: string[];
  speed: Speed;
  onSpeed: (s: Speed) => void;
  onExit: () => void;
  theme: ThemeName;
  view: TopicView;
  onView: (v: TopicView) => void;
  /** Stacked page (narrow window). */
  narrow: boolean;
  /** The topic's name; the view switch is this view's own. */
  header: (viewSwitch: React.ReactNode) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const trace = useCompareTrace(a, b, initial);
  const total = Math.max(trace.steps[0].length, trace.steps[1].length);
  const player = usePlayer(total, `compare:${a.id}:${b.id}:${trace.version}`, { speed, onSpeed });

  // The page's shortcuts drive this player while compare mode is open.
  const playerRef = useRef(player);
  playerRef.current = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = playerKeyAction(e);
      if (!action) return;
      e.preventDefault();
      playerRef.current[action]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (total === 0) return null;
  const counterRows = Math.max(a.counters.length, b.counters.length);
  const panes = ([a, b] as const).map((def, k) => ({ def, title: titles[k]!, steps: trace.steps[k as 0 | 1], ...paneStep(trace.steps[k as 0 | 1], player.step) }));

  return (
    <section
      aria-label={t("learn.compare.label", { a: titles[0], b: titles[1] })}
      className={cn("flex flex-col", narrow ? "overflow-clip rounded-card border border-card-line bg-card" : "h-full min-h-0 overflow-auto")}
      data-testid="compare"
    >
      <div className="flex-none">{header(<ViewSwitch view={view} onView={onView} />)}</div>
      <div className="flex flex-none flex-wrap items-center justify-between gap-x-3 gap-y-2 px-6 py-3">
        <h2 className="text-[17px] font-bold">{t("learn.compare.heading")}</h2>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onExit} data-testid="compare-exit">
            <X aria-hidden className="size-4" />
            {t("learn.compare.exit")}
          </Button>
        </div>
      </div>
      <div className="grid flex-[1_0_auto] gap-3 px-5 [grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr))]">
        {panes.map((p, k) => (
          <div key={p.def.id} className="flex min-w-0 flex-col overflow-hidden rounded-card border border-card-line bg-card" data-testid={`compare-pane-${k}`}>
            <div className="flex min-h-10 items-center justify-between gap-2 px-6 pt-2">
              <h3 className="font-semibold">{p.title}</h3>
              {p.finished && (
                <span className="flex items-center gap-1 rounded-full bg-accent px-2 py-0.5 text-xs font-medium" data-testid="compare-finished">
                  <CheckCircle2 aria-hidden className="size-3.5" />
                  {t("learn.compare.finished")}
                </span>
              )}
            </div>
            <TopicScene def={p.def} steps={p.steps} index={Math.min(player.step, p.steps.length - 1)} theme={theme} view={view} onView={onView} pace={PACE[player.speed]} quick={player.dragging} className="min-h-[260px] flex-[1_0_260px]" compare counterRows={counterRows} />
            <div className="border-t px-6 py-3">
              <Narration steps={p.steps} beside={trace.steps[k === 0 ? 1 : 0]} step={p.step} live={k === 0} />
            </div>
          </div>
        ))}
      </div>
      {/* Sticky, so the shared player stays in view however tall the two panes are. */}
      <div className="sticky bottom-0 z-10 bg-background px-5 pt-3 pb-5 low:pb-3" data-testid="compare-controls">
        <PlayerRow player={player} total={total}>
          <YourInput
            def={a}
            input={input}
            presets={presets}
            values={trace.values}
            error={trace.error}
            onPreset={trace.applyPreset}
            onCustom={trace.applyCustom}
            onClearError={trace.clearError}
          />
        </PlayerRow>
      </div>
    </section>
  );
}
