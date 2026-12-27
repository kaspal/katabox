// The Visualize tab (ADR 0027, 0049): the chosen variables drawn at each stop, with
// what changed since the previous step. While this tab is open every stop carries the
// debugger's structured snapshot; closing it stops asking.
import { useContext, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, Columns2, Maximize2, ZoomIn, ZoomOut } from "lucide-react";
import { STILL, type Stage } from "@katabox/stage/canvas";
import type { StopInfo, VarInfo } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ViewSwitch } from "@/learn/canvas/ViewSwitch";
import { useSetting, useVisualizationsPref } from "@/lib/settings";
import { cn } from "@/lib/utils";
import type { Debugger } from "@/workspace/debug/useDebugger";
import { DebugBar, DebugToolbar } from "@/workspace/debug/DebugPanel";
import { Draw, type DrawContext } from "@/workspace/debug/visualize/Drawing";
import { diffModels, NO_CHANGES, nodeIndex } from "@/workspace/debug/visualize/diff";
import {
  DEFAULT_SETTINGS,
  chosenNames,
  intLocals,
  isPointer,
  modelsOf,
  parseSettings,
  settingKey,
  type Model,
  type ViewAs,
  type VizSettings,
} from "@/workspace/debug/visualize/model";
import { WIDE_KEYS, WideContext } from "@/workspace/debug/wide";
import { isDrawn } from "@/workspace/debug/visualize/poses";
import { ChangeLegend, ModelCard } from "@/workspace/debug/visualize/Views";

const HIDDEN_TYPES = new Set(["function", "module", "type", "builtin_function_or_method", "method"]);
const CONTAINER_TYPES = new Set(["list", "tuple", "dict", "defaultdict", "Counter", "OrderedDict", "deque", "Array", "Map", "Object"]);
const ZOOM = 1.25;

export function useVizSettings(problem: string) {
  return useSetting<VizSettings>(settingKey(problem), DEFAULT_SETTINGS, parseSettings);
}

/** Iso or 2D: the choice for this problem, else how Learn's scenes open. */
export function useVizView(settings: VizSettings, save: (s: VizSettings) => void): ["iso" | "2d", (v: "iso" | "2d") => void] {
  const [mode] = useVisualizationsPref();
  return [settings.view ?? (mode === "iso" ? "iso" : "2d"), (view) => save({ ...settings, view })];
}

/** The drawings for one stop, compared with the previous step's. */
export function StopCanvas({
  stop,
  previous,
  names,
  settings,
  draw,
}: {
  stop: StopInfo;
  previous: StopInfo | null;
  names: string[];
  settings: VizSettings;
  draw: DrawContext;
}) {
  const { t } = useTranslation();
  const snap = stop.snapshot;
  const models = useMemo(() => (snap ? modelsOf(snap, names, stop.locals, settings) : []), [snap, names, stop.locals, settings]);
  const [before, known] = useMemo(() => {
    const prev = previous?.snapshot;
    if (!prev) return [new Map<string, Model>(), undefined];
    // Every root of the previous step (not only the chosen ones): a node may move between
    // drawings, and its old place is wherever it was reachable from.
    const all = modelsOf(prev, (prev.roots ?? []).map((r) => r.name), previous.locals, settings);
    return [new Map(all.map((m) => [m.name, m])), nodeIndex(all)];
  }, [previous, settings]);
  const changes = useMemo(() => new Map(previous ? models.map((m) => [m.name, diffModels(before.get(m.name), m, known)]) : []), [previous, models, before, known]);
  if (!snap) return null;
  if (snap.error) {
    const key = snap.error === "too_large" ? "debug.visualize.error.too_large" : "debug.visualize.error.other";
    return <p className="text-sm text-muted-foreground">{t(key)}</p>;
  }
  const drawn = new Set(models.map((m) => m.name));
  const missing = names.filter((n) => !drawn.has(n));
  return (
    <Draw.Provider value={draw}>
    <div className={cn("min-w-0", draw.pane === "wide" ? "flex min-h-full flex-col gap-2.5" : "space-y-2.5")} data-testid="viz-canvas">
      {models.length === 0 && names.length === 0 && <p className="text-sm text-muted-foreground">{t("debug.visualize.empty")}</p>}
      {models.map((m) => (
        <ModelCard key={m.name} m={m} changes={changes.get(m.name) ?? NO_CHANGES} fill={draw.pane === "wide" && isDrawn(m) && models.filter(isDrawn).length === 1} />
      ))}
      {missing.map((n) => (
        <p key={n} className="text-xs text-muted-foreground">
          {t("debug.visualize.missing", { name: n })}
        </p>
      ))}
      {snap.truncated && <p className="text-xs text-muted-foreground">{t("debug.visualize.truncated")}</p>}
    </div>
    </Draw.Provider>
  );
}

/** The variables as chips: a chip draws its variable or not. Its menu has the rest: whether a
 * number points into the arrays, and how a container is drawn. */
export function Picker({ vars, names, settings, onChange }: { vars: VarInfo[]; names: string[]; settings: VizSettings; onChange: (s: VizSettings) => void }) {
  const { t } = useTranslation();
  const ints = intLocals(vars);
  return (
    <fieldset className="flex min-w-0 flex-wrap items-center gap-1.5" data-testid="viz-picker">
      <legend className="sr-only">{t("debug.visualize.choose")}</legend>
      {vars.map((v) => {
        const shown = names.includes(v.name), pointer = ints.has(v.name), container = shown && CONTAINER_TYPES.has(v.type);
        return (
          <span
            key={v.name}
            className="inline-flex h-9 items-center rounded-lg border border-card-line bg-chip font-mono text-[13px] font-semibold text-muted-foreground transition-colors hover:bg-chip-hover has-checked:bg-accent-soft has-checked:text-selected-foreground has-focus-visible:outline-2 has-focus-visible:outline-ring"
            data-chip={v.name}
          >
            <label className={cn("flex h-full cursor-pointer items-center gap-1.5 pl-3", pointer || container ? "pr-1.5" : "pr-3")}>
              <input
                type="checkbox"
                className="peer sr-only"
                checked={shown}
                aria-label={t("debug.visualize.show", { name: v.name })}
                onChange={() => onChange({ ...settings, show: shown ? names.filter((n) => n !== v.name) : [...names, v.name] })}
              />
              <Check aria-hidden className="hidden size-3.5 peer-checked:block" />
              {v.name}
            </label>
            {(pointer || container) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="flex h-full items-center rounded-r-lg pr-2 pl-1" aria-label={t("debug.visualize.options", { name: v.name })}>
                    <ChevronDown aria-hidden className="size-4" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {pointer && (
                    <DropdownMenuCheckboxItem
                      checked={isPointer(v.name, settings)}
                      aria-label={t("debug.visualize.pointer", { name: v.name })}
                      onCheckedChange={(on) => onChange({ ...settings, pointers: { ...settings.pointers, [v.name]: on === true } })}
                    >
                      {t("debug.visualize.pointers")}
                    </DropdownMenuCheckboxItem>
                  )}
                  {container && (
                    <>
                      <DropdownMenuLabel>{t("debug.visualize.viewAs", { name: v.name })}</DropdownMenuLabel>
                      <DropdownMenuRadioGroup value={settings.as[v.name] ?? "auto"} onValueChange={(as) => onChange({ ...settings, as: { ...settings.as, [v.name]: as as ViewAs } })}>
                        {(["auto", "graph", "heap"] as const).map((as) => (
                          <DropdownMenuRadioItem key={as} value={as}>
                            {t(`debug.visualize.as.${as}`)}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </span>
        );
      })}
      <Button size="xs" variant="ghost" onClick={() => onChange({ ...DEFAULT_SETTINGS, ...(settings.view ? { view: settings.view } : {}) })}>
        {t("debug.visualize.defaults")}
      </Button>
    </fieldset>
  );
}

/** Every variable's value now, what changed since the step before outlined and marked. */
export function Values({ vars, before, className }: { vars: VarInfo[]; /** The same variables at the previous step. */ before: VarInfo[] | null; className?: string }) {
  const { t } = useTranslation();
  if (vars.length === 0) return null;
  return (
    <dl className={cn("flex flex-none flex-wrap gap-2", className)} aria-label={t("debug.variables")} data-testid="viz-values">
      {vars.map((v) => {
        const changed = before !== null && before.find((b) => b.name === v.name)?.value !== v.value;
        return (
          <div
            key={v.name}
            className={cn("max-w-full min-w-16 rounded-xl border bg-accent px-3.5 py-1.5 font-mono", v.value.length > 24 && "min-w-40 flex-1", changed ? "border-viz-changed ring-1 ring-viz-changed" : "border-border")}
            data-variable={v.name}
            data-changed={changed ? "" : undefined}
          >
            <dt className="text-[13px] text-muted-foreground">
              {v.name}
              {changed && (
                <span className="font-bold text-viz-changed">
                  {" "}
                  <span aria-hidden>•</span>
                  <span className="sr-only">{t("debug.visualize.changed")}</span>
                </span>
              )}
            </dt>
            <dd className="truncate text-sm font-semibold" title={v.value}>
              {v.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export const variablesOf = (stop: StopInfo): VarInfo[] => [...stop.locals, ...stop.globals].filter((v) => !HIDDEN_TYPES.has(v.type));
/** The previous step's variables, when it was in the same function. */
export function variablesBefore(dbg: Debugger, stop: StopInfo): VarInfo[] | null {
  const p = dbg.previous;
  return p && p.stack[p.frame]?.function === stop.stack[stop.frame]?.function ? variablesOf(p) : null;
}

/** Makes every drawing of a pane larger or smaller. */
export function ZoomButtons({ stages }: { stages: Set<Stage> }) {
  const { t } = useTranslation();
  const by = (factor: number) =>
    stages.forEach((s) => {
      const mid: [number, number] = [s.cv.clientWidth / 2, s.cv.clientHeight / 2];
      s.glideTo(s.aim(factor, mid, mid) ?? STILL);
    });
  return (
    <div className="flex items-center">
      <Button size="icon-sm" variant="ghost" aria-label={t("debug.visualize.zoomOut")} title={t("debug.visualize.zoomOut")} onClick={() => by(1 / ZOOM)}>
        <ZoomOut aria-hidden />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label={t("debug.visualize.zoomIn")} title={t("debug.visualize.zoomIn")} onClick={() => by(ZOOM)}>
        <ZoomIn aria-hidden />
      </Button>
    </div>
  );
}

export function VisualizeTab({ dbg, problem, params, controls = false }: { dbg: Debugger; problem: string; params: string[]; /** With the step buttons (the Debug tab has its own above it). */ controls?: boolean }) {
  const { t } = useTranslation();
  const [settings, setSettings] = useVizSettings(problem);
  const [view, setView] = useVizView(settings, setSettings);
  const wide = useContext(WideContext);
  // Remembered per problem: stepping, re-running or a new session reopen it.
  const large = settings.large === true;
  const setLarge = (open: boolean) => setSettings({ ...settings, large: open || undefined });
  const stages = useRef(new Set<Stage>()).current, near = useRef(new Set<Stage>()).current;
  const names = useMemo(() => chosenNames(settings, params), [settings, params]);
  const stop = dbg.view?.state.state === "paused" ? dbg.view.state.stop : null;

  // Ask for snapshots while this tab is open, with the current names; stop when it closes.
  const dbgRef = useRef(dbg);
  dbgRef.current = dbg;
  const namesKey = JSON.stringify(names);
  useEffect(() => {
    void dbgRef.current.setVisualize(JSON.parse(namesKey) as string[]);
  }, [namesKey]);
  useEffect(() => () => void dbgRef.current.setVisualize(null), []);
  // A stop that came back without a snapshot (asked before the session knew): once per step.
  const retried = useRef<number | null>(null);
  useEffect(() => {
    if (stop && !stop.snapshot && !dbg.busy && dbg.visualize !== null && retried.current !== stop.step) {
      retried.current = stop.step;
      void dbg.setVisualize(dbg.visualize, true);
    }
  }, [stop, dbg]);

  const cut = !dbg.stepped;
  const panel = useMemo<DrawContext>(() => ({ pane: wide.on ? "wide" : "panel", view, cut, stages: near, asleep: large }), [view, cut, wide.on, near, large]);
  const dialog = useMemo<DrawContext>(() => ({ pane: "large", view, cut, stages }), [view, cut, stages]);
  const head = controls && <DebugBar dbg={dbg} />;
  if (!stop)
    return (
      <div className="space-y-3 p-4">
        {head}
        <p className="text-muted-foreground">{t("debug.visualize.paused")}</p>
      </div>
    );
  const total = dbg.view?.steps ?? 0;
  const vars = variablesOf(stop);
  return (
    <div className={cn("flex flex-col gap-3 p-4", wide.on && "[@media(min-height:700px)]:h-full [@media(min-height:700px)]:min-h-0")} data-testid="debug-visualize">
      {head}
      <div className="flex flex-none flex-wrap items-center gap-2">
        <Picker vars={vars} names={names} settings={settings} onChange={setSettings} />
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <ZoomButtons stages={near} />
          <ViewSwitch small view={view} onView={setView} />
          <Button size="icon-sm" variant="ghost" onClick={() => setLarge(true)} aria-label={t("debug.visualize.larger")} title={t("debug.visualize.larger")}>
            <Maximize2 aria-hidden />
          </Button>
          {!wide.on && (
            <Button size="sm" variant="secondary" onClick={wide.toggle} aria-keyshortcuts={WIDE_KEYS.replace("Ctrl", "Control")} title={`${t("workspace.layouts.pictureHint")} (${WIDE_KEYS})`} data-testid="wide-open">
              <Columns2 aria-hidden />
              {t("workspace.layouts.picture")}
            </Button>
          )}
        </div>
      </div>
      <div className={cn("min-w-0", wide.on && "[@media(min-height:700px)]:min-h-40 [@media(min-height:700px)]:flex-1 [@media(min-height:700px)]:overflow-auto")}>
        <StopCanvas stop={stop} previous={dbg.previous} names={names} settings={settings} draw={panel} />
      </div>
      <Values vars={vars} before={variablesBefore(dbg, stop)} className={cn(wide.on && "[@media(min-height:700px)]:max-h-[34%] [@media(min-height:700px)]:overflow-auto")} />
      <ChangeLegend />
      <Dialog open={large} onOpenChange={setLarge}>
        <DialogContent className="max-h-[92vh] overflow-auto sm:max-w-6xl" data-testid="viz-large">
          <DialogHeader>
            <DialogTitle>{t("debug.visualize.largerTitle", { step: stop.step + 1, total })}</DialogTitle>
            <DialogDescription>{t("debug.visualize.intro")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DebugToolbar dbg={dbg} />
            <div className="ml-auto flex items-center gap-2">
              <ZoomButtons stages={stages} />
              <ViewSwitch small view={view} onView={setView} />
            </div>
          </div>
          <ChangeLegend />
          <StopCanvas stop={stop} previous={dbg.previous} names={names} settings={settings} draw={dialog} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
