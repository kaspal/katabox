// The stage area of a topic page with the new graphics (ADR 0049, mockup 1): the scene
// fills the pane with its controls on it, then the narration and one player row. Same
// player, input and texts as `../Stage.tsx`. Loaded lazily, never in production builds.
import { useMemo, useState, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Pause, PencilLine, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Popover } from "radix-ui";
import { css, MARKS, THEMES, type ThemeName } from "@katabox/stage/canvas";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "../engine/media";
import type { Step, TracerDef } from "../engine/types";
import { SPEEDS, type Player } from "../engine/usePlayer";
import type { TopicView } from "../iso/useTopicView";
import { sceneOf } from "../poses";
import { legendOf, type LegendEntry } from "../poses/legend";
import { SceneFallback, sceneSummary } from "../scenes/common";
import { InputRow, type InputRowProps } from "../Stage";
import { lessonPace, PACE } from "./pace";
import type { Run } from "../lesson/play";
import type { LessonPlayer } from "../lesson/useLesson";
import { CONTROL, SOFT } from "./look";
import { StageBox } from "./StageBox";
import { wordsOf } from "./words";


/** A small block in the colour of the entry; lifted off its base when the scene lifts it, and
 * with the state's line in high contrast. */
function Swatch({ entry, theme }: { entry: LegendEntry; theme: ThemeName }) {
  const t = THEMES[theme], [top, side, , line] = t.fam[entry.family], mark = t.hc ? MARKS[entry.family] : undefined, y = entry.raised ? 0 : 3;
  if (entry.line)
    return (
      <svg aria-hidden viewBox="0 0 18 18" className="size-4.5 flex-none" data-family={entry.family}>
        <path d="M2 14 16 4" stroke={css(line)} strokeWidth="5.5" strokeLinecap="round" strokeDasharray={entry.line === "dashed" ? "3 7" : undefined} />
        <path d="M2 14 16 4" stroke={css(top)} strokeWidth="3" strokeLinecap="round" strokeDasharray={entry.line === "dashed" ? "3 7" : undefined} />
      </svg>
    );
  return (
    <svg aria-hidden viewBox="0 0 18 18" className="size-4.5 flex-none" opacity={entry.faded ? 0.5 : 1} data-family={entry.family}>
      {entry.raised && <path d="M3 16.5h12" stroke={css(line)} strokeWidth="1.5" strokeLinecap="round" />}
      <rect x="1.75" y={y + 0.75} width="14.5" height="12.5" rx="3" fill={css(side)} />
      <path d={`M1.75 ${y + 7}v-3.25a3 3 0 0 1 3-3h8.5a3 3 0 0 1 3 3v3.25z`} fill={css(top)} />
      <rect x="1.75" y={y + 0.75} width="14.5" height="12.5" rx="3" fill="none" stroke={css(line)} strokeWidth="1.5" />
      {mark && <rect x="4.5" y={y + 3.5} width="9" height="7" rx="1" fill="none" stroke={css(t.label)} strokeWidth={mark.twice ? 2.6 : 1.8} strokeDasharray={mark.dash.map((d) => d * 0.6).join(" ") || undefined} />}
    </svg>
  );
}

/** The Colours button; the legend opens above it. */
function Colours({ def, theme }: { def: TracerDef; theme: ThemeName }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <div
      className="flex flex-col items-start gap-2"
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) setOpen(false);
      }}
    >
      {open && (
        <ul id="stage-colours" aria-label={t("learn.stage.legend")} className={cn("grid gap-1.5 rounded-2xl bg-popover px-4 py-3 text-[13px]", SOFT)}>
          {legendOf(def).map((e) => (
            <li key={e.name} className="flex items-center gap-2">
              <Swatch entry={e} theme={theme} />
              {t(`learn.roles.${e.name}` as "learn.title")}
            </li>
          ))}
        </ul>
      )}
      <button type="button" aria-expanded={open} aria-controls={open ? "stage-colours" : undefined} onClick={() => setOpen((o) => !o)} className={cn(CONTROL, "h-10 bg-popover px-3.5 text-sm")}>
        {t("learn.stage.colours")}
      </button>
    </div>
  );
}

function ViewSwitch({ view, onView }: { view: TopicView; onView: (v: TopicView) => void }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t("learn.stage.view")} className={cn("flex gap-0.5 rounded-2xl bg-popover p-1", SOFT)} data-testid="view-switch">
      {(["iso", "2d"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={view === v}
          onClick={() => onView(v)}
          className={cn("h-9 rounded-xl px-4 text-sm font-semibold", view === v ? "bg-foreground text-background" : "text-foreground hover:bg-accent")}
        >
          {t(`learn.stage.views.${v}`)}
        </button>
      ))}
    </div>
  );
}

const sentence = (t: TFunction, step: Step) => t(`learn.narration.${step.narration.key}` as "learn.title", step.narration.params ?? {}) as string;

/** The narration, with room kept for the longest sentence of the run (the longest few by
 * letters, since which one takes most lines depends on the width). */
function Narration({ steps, step }: { steps: readonly Step[]; step: Step }) {
  const { t } = useTranslation();
  const longest = useMemo(() => [...new Set(steps.map((s) => sentence(t, s)))].sort((a, b) => b.length - a.length).slice(0, 5), [steps, t]);
  return (
    <div className="grid min-h-12 max-w-[76ch] text-base leading-normal">
      {longest.map((text) => (
        <span key={text} aria-hidden className="invisible col-start-1 row-start-1">
          {text}
        </span>
      ))}
      <p aria-live="polite" className="col-start-1 row-start-1" data-testid="narration">
        {sentence(t, step)}
      </p>
    </div>
  );
}

function Control({ label, keys, className, onClick, children }: { label: string; keys: string; className?: string; onClick: () => void; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} aria-keyshortcuts={keys} onClick={onClick} className={cn(CONTROL, "w-11", className)}>
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent>
        <span className="font-medium">{label}</span>
        <span className="block text-xs opacity-80">{t("learn.controls.shortcuts")}</span>
      </TooltipContent>
    </Tooltip>
  );
}

function PlayerRow({ player, total, children }: { player: Player; total: number; children: ReactNode }) {
  const { t } = useTranslation();
  const playing = player.playing;
  const speed = t("learn.controls.speed");
  const play = playing ? t("learn.controls.pause") : t("learn.controls.play");
  // One row from a pane of 560 px (32rem inside its padding): first Play gets narrower, then
  // "Your input" is an icon. Smaller panes wrap.
  return (
    <div role="group" aria-label={t("learn.controls.label")} className="@container">
      <div className="flex flex-wrap items-center gap-2 @[32rem]:flex-nowrap @2xl:gap-2.5">
      <button
        type="button"
        aria-label={`${speed}: ${player.speed}×`}
        title={speed}
        onClick={() => player.setSpeed(SPEEDS[(SPEEDS.indexOf(player.speed) + 1) % SPEEDS.length]!)}
        className={cn(CONTROL, "w-13 font-mono text-sm")}
      >
        {player.speed}×
      </button>
      <Control label={t("learn.controls.restart")} keys="Home" onClick={player.restart}>
        <RotateCcw aria-hidden className="size-4" />
      </Control>
      <Control label={t("learn.controls.back")} keys="ArrowLeft" onClick={player.back}>
        <SkipBack aria-hidden className="size-4" />
      </Control>
      <Control label={play} keys="Space" onClick={player.toggle} className="w-29 gap-2 bg-primary @2xl:w-33 text-sm @2xl:text-base text-primary-foreground shadow-none hover:bg-primary/90 dark:shadow-none">
        {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
        {play}
      </Control>
      <Control label={t("learn.controls.forward")} keys="ArrowRight" onClick={player.forward}>
        <SkipForward aria-hidden className="size-4" />
      </Control>
      <input
        type="range"
        min={0}
        max={Math.max(0, total - 1)}
        value={player.step}
        aria-label={t("learn.controls.timeline")}
        aria-valuetext={t("learn.controls.step", { step: player.step + 1, total })}
        onChange={(e) => player.seek(Number(e.target.value), { drag: true })}
        onPointerUp={player.endDrag}
        onKeyUp={player.endDrag}
        onBlur={player.endDrag}
        className="h-7 min-w-10 flex-[1_1_6rem] cursor-pointer accent-primary"
      />
      <span className="flex-none text-right font-mono text-[13px] whitespace-nowrap text-muted-foreground tabular-nums" style={{ minWidth: `${2 * String(total).length + 3}ch` }} data-testid="step-label">
        {player.step + 1} / {total}
      </span>
      {children}
      </div>
    </div>
  );
}

/** "Your input": the presets and the fields of today's input row, in a popover. It closes
 * once an input is accepted, so the new run is in view; an error keeps it open. */
function YourInput(props: InputRowProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = t("learn.input.own");
  return (
    <Popover.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) props.onClearError();
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Popover.Trigger aria-label={label} className={cn(CONTROL, "w-11 text-sm @2xl:w-auto @2xl:px-4")}>
            <PencilLine aria-hidden className="size-4 @2xl:hidden" />
            <span className="hidden @2xl:inline">{label}</span>
          </Popover.Trigger>
        </TooltipTrigger>
        <TooltipContent className="@2xl:hidden">{label}</TooltipContent>
      </Tooltip>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} collisionPadding={12} aria-label={label} className={cn("z-50 w-[min(26rem,calc(100vw-2rem))] rounded-2xl bg-popover p-4 text-popover-foreground outline-none", SOFT)}>
          <InputRow
            {...props}
            stacked
            onPreset={(id) => {
              const ok = props.onPreset(id);
              if (ok) setOpen(false);
              return ok;
            }}
            onCustom={(texts) => {
              const ok = props.onCustom(texts);
              if (ok) setOpen(false);
              return ok;
            }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type SceneProps = {
  def: TracerDef;
  steps: readonly Step[];
  /** The step on screen. */
  index: number;
  theme: ThemeName;
  view: TopicView;
  onView: (v: TopicView) => void;
  pace: number;
  quick?: boolean;
  className?: string;
  bottomRight?: ReactNode;
};

/** The scene of a run with its counters, the view switch and the colours on it, and the same
 * picture as text. */
function TopicScene({ def, steps, index, theme, view, onView, pace, quick, className, bottomRight }: SceneProps) {
  const { t } = useTranslation();
  const still = useReducedMotion();
  const scene = useMemo(() => sceneOf(def, steps, wordsOf(t, def)), [def, steps, t]);
  // Room for the longest number of the run: the scene keeps clear of the counters, so it
  // would move when they grow.
  const digits = useMemo(() => Math.max(1, ...steps.map((s) => Math.max(...def.counters.map((c) => String(s.counters[c.slot]).length), 1))), [def, steps]);
  const step = steps[index]!;
  // Outlines, the plane and tables are drawn from above only: they have no switch.
  const flat = !!scene.shot.only2d;
  return (
    <>
      <StageBox
        className={className}
        scene={scene}
        index={index}
        theme={theme}
        view={flat ? "2d" : view}
        still={still}
        pace={pace}
        quick={quick}
        label={sceneSummary(t, step)}
        topLeft={
          def.counters.length > 0 && (
            <dl className="grid grid-cols-[auto_auto] gap-x-2.5 gap-y-0.5 font-mono text-[13px]" data-testid="counters">
              {def.counters.map((c) => (
                <div key={c.label} className="contents">
                  <dt className="text-muted-foreground">{t(`learn.stage.counter.${c.label}`)}</dt>
                  <dd className="font-bold tabular-nums" style={{ minWidth: `${digits}ch` }}>{step.counters[c.slot]}</dd>
                </div>
              ))}
            </dl>
          )
        }
        topRight={!flat && <ViewSwitch view={view} onView={onView} />}
        bottomLeft={legendOf(def).length > 0 && <Colours def={def} theme={theme} />}
        bottomRight={bottomRight}
      />
      <SceneFallback t={t} step={step} def={def} />
    </>
  );
}

const FRAME = { narrow: "flex flex-col overflow-hidden rounded-2xl border bg-card", wide: "flex flex-[1_0_auto] flex-col" };
const HIGH = { narrow: "h-[clamp(322px,56vh,562px)]", wide: "min-h-[322px] flex-[1_0_322px] border-t" };

export type CanvasStageProps = {
  def: TracerDef;
  steps: readonly Step[];
  player: Player;
  theme: ThemeName;
  view: TopicView;
  onView: (v: TopicView) => void;
  /** Stacked page (narrow window): the scene gets a height of its own. */
  narrow: boolean;
} & Omit<InputRowProps, "def" | "stacked">;

export default function CanvasStage({ def, steps, player, theme, view, onView, narrow, ...input }: CanvasStageProps) {
  const { t } = useTranslation();
  const index = Math.min(player.step, steps.length - 1), mode = narrow ? "narrow" : "wide";
  return (
    <section aria-label={t("learn.stage.label")} className={FRAME[mode]} data-testid="canvas-stage">
      <TopicScene def={def} steps={steps} index={index} theme={theme} view={view} onView={onView} pace={PACE[player.speed]} quick={player.dragging} className={cn("border-b", HIGH[mode])} />
      <div className="flex flex-col gap-3 px-6 pt-3.5 pb-4.5">
        <Narration steps={steps} step={steps[index]!} />
        <PlayerRow player={player} total={steps.length}>
          <YourInput def={def} {...input} />
        </PlayerRow>
      </div>
    </section>
  );
}

/** The scene while the Lesson tab is open (ADR 0050): it fills the pane and plays the step's
 * stretch once. No narration, timeline or input, so the lesson's text is the only one. */
export function CanvasLesson({ def, run, player, theme, view, onView, still, narrow }: { def: TracerDef; run: Run; player: LessonPlayer; still: boolean } & Pick<CanvasStageProps, "theme" | "view" | "onView" | "narrow">) {
  const { t } = useTranslation();
  const mode = narrow ? "narrow" : "wide", again = player.ended && !still, many = player.count > 1;
  const label = again ? t("learn.lesson.again") : player.playing ? t("learn.controls.pause") : t("learn.controls.play");
  const Icon = again ? RotateCcw : player.playing ? Pause : Play;
  // The buttons keep their places from step to step, so the scene never moves for them.
  const by = (action: "back" | "forward", off: boolean) => (
    <button
      type="button"
      aria-label={t(`learn.controls.${action}`)}
      aria-keyshortcuts={action === "back" ? "ArrowLeft" : "ArrowRight"}
      disabled={player.asking || off}
      onClick={() => player.act(action)}
      className={cn(CONTROL, "h-10 w-10 bg-popover disabled:opacity-50")}
    >
      {action === "back" ? <SkipBack aria-hidden className="size-4" /> : <SkipForward aria-hidden className="size-4" />}
    </button>
  );
  return (
    <section aria-label={t("learn.stage.label")} className={FRAME[mode]} data-testid="canvas-lesson" data-frame={player.frame}>
      <TopicScene
        def={def}
        steps={run.steps}
        index={player.frame}
        theme={theme}
        view={view}
        onView={onView}
        pace={lessonPace(player.every)}
        className={HIGH[mode]}
        bottomRight={
          <div role="group" aria-label={t("learn.lesson.controls")} className="flex items-center gap-2">
            <span className="min-w-14 text-right font-mono text-xs text-muted-foreground tabular-nums" data-testid="lesson-picture">
              {many && !player.asking && t("learn.lesson.picture", { at: player.at + 1, total: player.count })}
            </span>
            {by("back", player.at === 0)}
            {!still && (
              <button type="button" aria-keyshortcuts="Space" disabled={player.asking} onClick={() => player.act("toggle")} className={cn(CONTROL, "h-10 min-w-34 gap-2 bg-popover px-3.5 text-sm disabled:opacity-50")} data-testid="lesson-play">
                <Icon aria-hidden className="size-4" />
                {label}
              </button>
            )}
            {by("forward", player.at >= player.count - 1)}
          </div>
        }
      />
    </section>
  );
}
