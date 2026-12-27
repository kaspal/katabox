// The stage area of a topic page (ADR 0049, 0052): the scene fills the pane; the topic's name
// lies along its top, the counters, the narration and the player's bar along its bottom. Its
// parts also make up the Lesson tab's stage and Compare.
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Palette, Pause, PencilLine, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Popover } from "radix-ui";
import { css, MARKS, THEMES, type ThemeName } from "@katabox/stage/canvas";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "../engine/media";
import type { Step, TracerDef } from "../engine/types";
import { SPEEDS, type Player, type Speed } from "../engine/usePlayer";
import type { TopicView } from "./useTopicView";
import { sceneOf } from "../poses";
import { legendOf, type LegendEntry } from "../poses/legend";
import { SceneFallback, sceneSummary } from "./describe";
import { InputRow, type InputRowProps } from "./InputRow";
import { lessonPace, PACE } from "./pace";
import type { Run } from "../lesson/play";
import type { LessonPlayer } from "../lesson/useLesson";
import { CONTROL, FLOAT, IN_BAR, SOFT } from "./look";
import { StageBox } from "./StageBox";
import { ViewSwitch } from "./ViewSwitch";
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
export function Colours({ def, theme, compare, bar = false }: { def: TracerDef; theme: ThemeName; compare?: boolean; /** In the player's bar: an icon where room is short, and the legend opens to the left. */ bar?: boolean }) {
  const { t } = useTranslation(), id = useId();
  const [open, setOpen] = useState(false);
  if (legendOf(def, compare).length === 0) return null;
  return (
    <div
      className={bar ? "relative flex-none" : "flex flex-col items-start gap-2"}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) setOpen(false);
      }}
    >
      {open && (
        <ul id={id} aria-label={t("learn.stage.legend")} className={cn("grid gap-1.5 rounded-2xl bg-popover px-4 py-3 text-[13px]", bar && "absolute right-0 bottom-[calc(100%+18px)] z-20 w-max max-w-[min(320px,70vw)]", SOFT)}>
          {legendOf(def, compare).map((e) => (
            <li key={e.name} className="flex items-center gap-2">
              <Swatch entry={e} theme={theme} />
              {t(`learn.roles.${e.name}` as "learn.title")}
            </li>
          ))}
        </ul>
      )}
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)} aria-label={t("learn.stage.colours")} title={t("learn.stage.colours")} className={cn(bar ? cn(IN_BAR, "min-w-11 px-3 @2xl:px-4") : cn(CONTROL, "h-10 bg-popover px-3.5 text-sm"))}>
        {bar && <Palette aria-hidden className="size-4.5 @2xl:hidden" />}
        <span className={bar ? "hidden @2xl:inline" : undefined}>{t("learn.stage.colours")}</span>
      </button>
    </div>
  );
}

const sentence = (t: TFunction, step: Step) => t(`learn.narration.${step.narration.key}` as "learn.title", step.narration.params ?? {}) as string;

/** The narration, with room kept for the longest sentence of the run (the longest few by
 * letters, since which one takes most lines depends on the width). One narration per page is
 * read out (`live`). */
export function Narration({ steps, step, live = true, beside }: { steps: readonly Step[]; step: Step; live?: boolean; /** The run next to it (Compare): both keep room for the longer texts, so the scenes above are equally high. */ beside?: readonly Step[] }) {
  const { t } = useTranslation();
  const longest = useMemo(() => [...new Set([...steps, ...(beside ?? [])].map((s) => sentence(t, s)))].sort((a, b) => b.length - a.length).slice(0, 5), [steps, beside, t]);
  return (
    <div className="grid min-h-12 max-w-[76ch] text-base leading-normal">
      {longest.map((text) => (
        <span key={text} aria-hidden className="invisible col-start-1 row-start-1">
          {text}
        </span>
      ))}
      <p aria-live={live ? "polite" : "off"} className="col-start-1 row-start-1" data-testid="narration">
        {sentence(t, step)}
      </p>
    </div>
  );
}

function Control({ label, keys, className, onClick, disabled, children, ...rest }: { label: string; keys: string; className?: string; onClick: () => void; disabled?: boolean; children: ReactNode; "data-testid"?: string }) {
  const { t } = useTranslation();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={label} aria-keyshortcuts={keys} disabled={disabled} onClick={onClick} className={cn(IN_BAR, "w-10", className)} {...rest}>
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

/** The large cream button at the start of the bar. */
const PLAY = "size-12 rounded-2xl bg-pick text-pick-foreground hover:bg-pick/90";

function SpeedButton({ speed, onSpeed }: { speed: Speed; onSpeed: (s: Speed) => void }) {
  const { t } = useTranslation();
  const label = t("learn.controls.speed");
  return (
    <button type="button" aria-label={`${label}: ${speed}×`} title={label} onClick={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)} className={cn(IN_BAR, "min-w-13 px-2 font-mono text-sm")}>
      {speed}×
    </button>
  );
}

/** The bar with everything that moves the picture. In a narrow pane the timeline gets a line
 * of its own. */
function Bar({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={cn("@container rounded-[22px]", FLOAT)}>
      <div className="flex min-h-[64px] flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 @[36rem]:flex-nowrap">{children}</div>
    </div>
  );
}
const LINE = "flex min-w-0 basis-full items-center gap-3 px-1 -order-1 @[36rem]:order-none @[36rem]:flex-1 @[36rem]:basis-0";

export function PlayerRow({ player, total, children }: { player: Player; total: number; children: ReactNode }) {
  const { t } = useTranslation();
  const playing = player.playing;
  const play = playing ? t("learn.controls.pause") : t("learn.controls.play");
  return (
    <Bar label={t("learn.controls.label")}>
      <Control label={play} keys="Space" onClick={player.toggle} className={PLAY}>
        {playing ? <Pause aria-hidden className="size-5 fill-current" /> : <Play aria-hidden className="size-5 fill-current" />}
      </Control>
      <Control label={t("learn.controls.restart")} keys="Home" onClick={player.restart}>
        <RotateCcw aria-hidden className="size-4" />
      </Control>
      <Control label={t("learn.controls.back")} keys="ArrowLeft" onClick={player.back}>
        <SkipBack aria-hidden className="size-4" />
      </Control>
      <Control label={t("learn.controls.forward")} keys="ArrowRight" onClick={player.forward}>
        <SkipForward aria-hidden className="size-4" />
      </Control>
      <span className={LINE}>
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
          className="h-7 min-w-10 flex-1 cursor-pointer accent-primary"
        />
        <span className="flex-none text-right font-mono text-[13px] whitespace-nowrap text-muted-foreground tabular-nums" style={{ minWidth: `${2 * String(total).length + 3}ch` }} data-testid="step-label">
          {player.step + 1} / {total}
        </span>
      </span>
      <SpeedButton speed={player.speed} onSpeed={player.setSpeed} />
      {children}
    </Bar>
  );
}

/** "Your input": the presets and the fields of today's input row, in a popover. It closes
 * once an input is accepted, so the new run is in view; an error keeps it open. */
export function YourInput({ startOpen = false, onOpened, ...props }: InputRowProps & { /** Opened from the lesson, which has inputs of its own. */ startOpen?: boolean; onOpened?: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!startOpen) return;
    setOpen(true);
    onOpened?.();
  }, [startOpen, onOpened]);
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
          <Popover.Trigger aria-label={label} className={cn(IN_BAR, "w-11 @2xl:w-auto @2xl:px-4")}>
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
  /** Along the top, with the view switch where the topic has one. */
  top?: (viewSwitch: ReactNode) => ReactNode;
  /** Along the bottom: the narration and the bar. */
  bottom?: ReactNode;
  /** Beside another topic: simpler pictures, and one view switch for both, elsewhere. */
  compare?: boolean;
  /** Room for this many counters: beside another topic both keep the same, for equal scenes. */
  counterRows?: number;
};

/** The scene of a run with its counters, the view switch and the colours on it, and the same
 * picture as text. */
export function TopicScene({ def, steps, index, theme, view, onView, pace, quick, className, top, bottom, compare = false, counterRows }: SceneProps) {
  const { t } = useTranslation();
  const still = useReducedMotion();
  const scene = useMemo(() => sceneOf(def, steps, wordsOf(t, def), compare), [def, steps, t, compare]);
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
        top={top?.(!flat && <ViewSwitch view={view} onView={onView} />)}
        bottom={bottom}
        topLeft={
          compare && def.counters.length > 0 && (
            <dl className="grid grid-cols-[auto_auto] gap-x-2.5 content-start gap-y-0.5 font-mono text-[13px]" style={counterRows ? { minHeight: `calc(${counterRows} * 1.5em + ${counterRows - 1} * 2px)` } : undefined} data-testid="counters">
              {def.counters.map((c) => (
                <div key={c.label} className="contents">
                  <dt className="text-muted-foreground">{t(`learn.stage.counter.${c.label}`)}</dt>
                  <dd className="font-bold tabular-nums" style={{ minWidth: `${digits}ch` }}>{step.counters[c.slot]}</dd>
                </div>
              ))}
            </dl>
          )
        }
        bottomLeft={
          compare
            ? legendOf(def, compare).length > 0 && <Colours def={def} theme={theme} compare />
            : def.counters.length > 0 && (
                <dl className="flex flex-wrap gap-2.5 low:gap-1.5" data-testid="counters">
                  {def.counters.map((c) => (
                    <div key={c.label} className={cn("min-w-24 rounded-xl px-[18px] pt-2 pb-2.5 low:min-w-0 low:px-3 low:py-1", FLOAT)}>
                      <dt className="text-[13px] text-muted-foreground first-letter:uppercase">{t(`learn.stage.counter.${c.label}`)}</dt>
                      <dd className="font-mono text-[23px] leading-tight font-bold tabular-nums low:text-lg" style={{ minWidth: `${digits}ch` }}>{step.counters[c.slot]}</dd>
                    </div>
                  ))}
                </dl>
              )
        }
      />
      <SceneFallback t={t} step={step} def={def} />
    </>
  );
}

/** Narrow page: the scene gets a height of its own; else it fills the pane. */
const FRAME = (narrow: boolean) => cn("relative flex flex-col overflow-hidden", narrow ? "h-[clamp(480px,78vh,720px)] rounded-card border border-card-line bg-card" : "h-full min-h-0");
/** The bars keep clear of the pane's edges. */
const AT_BOTTOM = "flex flex-col gap-2.5 px-5 pt-1 pb-5 low:gap-1.5 low:px-3 low:pb-3";

type Look = {
  theme: ThemeName;
  view: TopicView;
  onView: (v: TopicView) => void;
  /** Stacked page (narrow window). */
  narrow: boolean;
  /** The topic's name and what stands beside it. */
  header: (viewSwitch: ReactNode) => ReactNode;
};
export type CanvasStageProps = {
  def: TracerDef;
  steps: readonly Step[];
  player: Player;
  /** "Your input" was asked for in the lesson: open it here. */
  askInput?: boolean;
  onAsked?: () => void;
} & Look & Omit<InputRowProps, "def">;

export function CanvasStage({ def, steps, player, theme, view, onView, narrow, header, askInput, onAsked, ...input }: CanvasStageProps) {
  const { t } = useTranslation();
  const index = Math.min(player.step, steps.length - 1);
  return (
    <section aria-label={t("learn.stage.label")} className={FRAME(narrow)} data-testid="canvas-stage">
      <TopicScene
        def={def}
        steps={steps}
        index={index}
        theme={theme}
        view={view}
        onView={onView}
        pace={PACE[player.speed]}
        quick={player.dragging}
        className="min-h-0 flex-1"
        top={header}
        bottom={
          <div className={AT_BOTTOM}>
            <div className={cn("rounded-[18px] px-5 py-2.5 low:py-1.5", FLOAT)}>
              <Narration steps={steps} step={steps[index]!} />
            </div>
            <PlayerRow player={player} total={steps.length}>
              <Colours bar def={def} theme={theme} />
              <YourInput def={def} startOpen={askInput} onOpened={onAsked} {...input} />
            </PlayerRow>
          </div>
        }
      />
    </section>
  );
}

/** The scene while the Lesson tab is open (ADR 0050): it plays the step's stretch once. No
 * narration, timeline or input, so the lesson's text is the only one; "Your input" leads to
 * the full run. */
export function CanvasLesson({ def, run, player, theme, view, onView, still, narrow, header, speed, onSpeed, onInput }: { def: TracerDef; run: Run; player: LessonPlayer; still: boolean; speed: Speed; onSpeed: (s: Speed) => void; onInput: () => void } & Look) {
  const { t } = useTranslation();
  const again = player.ended && !still, many = player.count > 1;
  const label = again ? t("learn.lesson.again") : player.playing ? t("learn.controls.pause") : t("learn.controls.play");
  const Icon = again ? RotateCcw : player.playing ? Pause : Play;
  const own = t("learn.input.own");
  // The buttons keep their places from step to step, so the scene never moves for them.
  const by = (action: "back" | "forward", off: boolean) => (
    <Control label={t(`learn.controls.${action}`)} keys={action === "back" ? "ArrowLeft" : "ArrowRight"} disabled={player.asking || off} onClick={() => player.act(action)}>
      {action === "back" ? <SkipBack aria-hidden className="size-4" /> : <SkipForward aria-hidden className="size-4" />}
    </Control>
  );
  return (
    <section aria-label={t("learn.stage.label")} className={FRAME(narrow)} data-testid="canvas-lesson" data-frame={player.frame}>
      <TopicScene
        def={def}
        steps={run.steps}
        index={player.frame}
        theme={theme}
        view={view}
        onView={onView}
        pace={lessonPace(player.every)}
        className="min-h-0 flex-1"
        top={header}
        bottom={
          <div className={AT_BOTTOM}>
            <Bar label={t("learn.lesson.controls")}>
              {!still && (
                <Control label={label} keys="Space" disabled={player.asking} onClick={() => player.act("toggle")} className={PLAY} data-testid="lesson-play">
                  <Icon aria-hidden className={cn("size-5", !again && "fill-current")} />
                  <span className="sr-only">{label}</span>
                </Control>
              )}
              {by("back", player.at === 0)}
              {by("forward", player.at >= player.count - 1)}
              <span className={LINE}>
                <span aria-hidden className="h-1.5 min-w-10 flex-1 overflow-hidden rounded-full bg-chip hc:outline-1 hc:outline-border">
                  <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: player.asking ? 0 : `${((player.at + 1) / player.count) * 100}%` }} />
                </span>
                <span className="min-w-[7.5rem] flex-none text-right font-mono text-[13px] whitespace-nowrap text-muted-foreground tabular-nums" data-testid="lesson-picture">
                  {many && !player.asking && t("learn.lesson.picture", { at: player.at + 1, total: player.count })}
                </span>
              </span>
              <SpeedButton speed={speed} onSpeed={onSpeed} />
              <Colours bar def={def} theme={theme} />
              <button type="button" aria-label={own} title={own} onClick={onInput} className={cn(IN_BAR, "w-11 @2xl:w-auto @2xl:px-4")}>
                <PencilLine aria-hidden className="size-4 @2xl:hidden" />
                <span className="hidden @2xl:inline">{own}</span>
              </button>
            </Bar>
          </div>
        }
      />
    </section>
  );
}
