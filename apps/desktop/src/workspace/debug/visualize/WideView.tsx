// The wide view (D8): code and variables on the left, the drawings on the right, over the
// whole workspace. The same debug session: nothing runs again. The workspace page keeps the
// panels behind it, so the same button or Esc shows them exactly as they were.
import { useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Minimize2 } from "lucide-react";
import type { Stage } from "@katabox/stage/canvas";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { ErrorNotice } from "@/components/ErrorNotice";
import { ViewSwitch } from "@/learn/canvas/ViewSwitch";
import { DebugToolbar, Status } from "@/workspace/debug/DebugPanel";
import type { Debugger } from "@/workspace/debug/useDebugger";
import type { DrawContext } from "@/workspace/debug/visualize/Drawing";
import { chosenNames } from "@/workspace/debug/visualize/model";
import { ChangeLegend } from "@/workspace/debug/visualize/Views";
import { Picker, StopCanvas, useVizSettings, useVizView, variablesBefore, variablesOf, ZoomButtons } from "@/workspace/debug/visualize/VisualizeTab";
import { WIDE_KEYS, WideContext } from "@/workspace/debug/wide";

export function WideView({ dbg, problem, params, program, code, layout, onLayout }: { dbg: Debugger; problem: string; params: string[]; program: boolean; /** The code with the running line, read only. */ code: ReactNode; layout?: Record<string, number>; onLayout: (l: Record<string, number>) => void }) {
  const { t } = useTranslation();
  const wide = useContext(WideContext);
  const [settings, setSettings] = useVizSettings(problem);
  const [view, setView] = useVizView(settings, setSettings);
  const names = useMemo(() => chosenNames(settings, params), [settings, params]);
  const stages = useRef(new Set<Stage>()).current;
  const cut = !dbg.stepped;
  const draw = useMemo<DrawContext>(() => ({ pane: "wide", view, cut, stages }), [view, cut, stages]);
  const leave = useRef<HTMLButtonElement>(null);
  useEffect(() => leave.current?.focus({ preventScroll: true }), []);
  const stop = dbg.view?.state.state === "paused" ? dbg.view.state.stop : null;
  const inside = useMemo(() => ({ ...wide, inside: true }), [wide]);
  return (
    <WideContext.Provider value={inside}>
      <section aria-label={t("debug.wide.label")} className="absolute inset-0 z-10 flex flex-col bg-background" data-testid="wide-view">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b px-3 py-1.5">
          <DebugToolbar dbg={dbg} />
          <Status dbg={dbg} program={program} />
          <div className="ml-auto flex items-center gap-2">
            <ZoomButtons stages={stages} />
            <ViewSwitch small view={view} onView={setView} />
            <Button ref={leave} size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={wide.toggle} aria-pressed aria-keyshortcuts="Control+Shift+E Escape" title={`${t("debug.wide.close")} (${WIDE_KEYS}, Esc)`} data-testid="wide-close">
              <Minimize2 aria-hidden className="size-3.5" />
              {t("debug.wide.open")}
            </Button>
          </div>
        </div>
        <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1" defaultLayout={layout} onLayoutChanged={onLayout}>
          <ResizablePanel id="wide-code" defaultSize="36" minSize="22">
            <div className="flex h-full min-h-0 flex-col">
              <div className="min-h-0 flex-[3]">{code}</div>
              {stop && (
                <div className="min-h-0 flex-[2] overflow-auto border-t p-3">
                  <Picker vars={variablesOf(stop)} before={variablesBefore(dbg, stop)} names={names} settings={settings} onChange={setSettings} />
                </div>
              )}
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel id="wide-drawing" minSize="35">
            <div className="flex h-full min-h-0 flex-col gap-2 p-3">
              {dbg.error !== null && <ErrorNotice error={dbg.error} />}
              <ChangeLegend />
              <div className="min-h-0 flex-1 overflow-auto">
                {stop ? <StopCanvas stop={stop} previous={dbg.previous} names={names} settings={settings} draw={draw} /> : <p className="text-sm text-muted-foreground">{t("debug.visualize.paused")}</p>}
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </section>
    </WideContext.Provider>
  );
}
