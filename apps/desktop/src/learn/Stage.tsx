// The stage (ADR 0029, mockup "Main"): legend and counters, the scene, the narration,
// the playback controls and the input row.
import { useId, useState } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import type { LearnInput } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { fieldsOf, presetIds, valueLimits, type PresetId } from "./engine/inputs";
import type { TraceError } from "./engine/useTrace";
import { SPEEDS, isSpeed, type Player } from "./engine/usePlayer";
import type { Role, Step, TracerDef } from "./engine/types";
import type { Run } from "./lesson/play";
import type { LessonPlayer } from "./lesson/useLesson";
import { roleName } from "./scenes/common";
import { RoleSwatch } from "./stage/tiles";
import { stepTag } from "./stage/stepTag";
import { hasIso } from "./isoTopics";
import { IsoView } from "./iso/IsoView";
import { useTopicView, type TopicView } from "./iso/useTopicView";
import { SCENES } from "./scenes";

function Swatch({ role }: { role: Role }) {
  return <RoleSwatch role={role} />;
}

function errorText(t: TFunction, e: TraceError): string {
  switch (e.code) {
    case "count":
      return t("learn.input.errors.count", { min: e.min, max: e.max });
    case "nan":
      return t("learn.input.errors.nan", { token: e.token });
    case "range":
      return t("learn.input.errors.range", { value: e.value, min: e.min, max: e.max });
    case "steps":
      return t("learn.input.errors.steps", { max: e.max });
    case "unsorted":
      return t("learn.input.errors.unsorted");
    case "target":
      return t("learn.input.errors.target", { min: e.min, max: e.max });
    case "custom": {
      // A `field` parameter is a field key: show its label.
      const params = { ...e.params };
      if (typeof params.field === "string") params.field = t(`learn.input.field.${params.field}` as "learn.title");
      return t(`learn.input.errors.custom.${e.key}` as "learn.title", params);
    }
  }
}

/** Legend and counters, the scene and the narration of one topic's step. */
export function StagePane({
  def,
  step,
  instant,
  maxValue,
  live = true,
  index,
  total,
  quiet = false,
  shared,
}: {
  def: TracerDef;
  step: Step;
  instant: boolean;
  maxValue: number;
  /** Announce the narration (one pane per page does, so compare mode is not read twice). */
  live?: boolean;
  /** The step's place in the trace, for the step card's tag (Start, Done…). */
  index?: number;
  total?: number;
  /** Leave the narration out: a guided lesson has its own text (ADR 0050). */
  quiet?: boolean;
  /** The view, when the page keeps it (the "New graphics" switch shows both stages in one view). */
  shared?: [TopicView, (v: TopicView) => void];
}) {
  const { t } = useTranslation();
  const Scene = SCENES[def.scene];
  const iso = hasIso(def.id);
  const own = useTopicView(def.id, iso);
  const [view, setView] = shared ?? own;
  const narration = t(`learn.narration.${step.narration.key}` as "learn.title", step.narration.params ?? {});
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2.5 text-xs text-muted-foreground">
        <ul aria-label={t("learn.stage.legend")} className="flex flex-wrap gap-1.5">
          {def.legend.map((role) => (
            <li key={role} className="flex items-center gap-1.5 rounded-full border-[1.5px] border-border bg-chip px-2 py-0.5 text-foreground">
              <Swatch role={role} />
              {roleName(t, role, def)}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
        <dl className="flex flex-wrap gap-1.5 font-mono" data-testid="counters">
          {def.counters.map((c) => (
            <div key={c.label} className="flex gap-1.5 rounded-full border-[1.5px] border-ol bg-chip px-2.5 py-0.5">
              <dt>{t(`learn.stage.counter.${c.label}`)}</dt>
              {/* Keyed by the value: a change remounts it and the chip flashes once. */}
              <dd key={step.counters[c.slot]} className="kb-flash rounded font-bold text-foreground">
                {step.counters[c.slot]}
              </dd>
            </div>
          ))}
        </dl>
        {iso && (
          <div role="radiogroup" aria-label={t("learn.stage.view")} className="flex overflow-hidden rounded-[11px] border-[1.5px] border-ol bg-chip font-mono text-xs font-bold" data-testid="view-switch">
            {(["2d", "iso"] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={view === v ? "bg-foreground px-2.5 py-1 text-background" : "px-2.5 py-1 text-foreground hover:bg-accent"}
              >
                {t(`learn.stage.views.${v}`)}
              </button>
            ))}
          </div>
        )}
        </div>
      </div>

      <div className="px-2 pt-1.5">
        {iso && view === "iso" ? (
          <IsoView step={step} def={def} maxValue={maxValue} />
        ) : (
          <Scene step={step} instant={instant} def={def} maxValue={maxValue} />
        )}
      </div>

      {!quiet && (
      <div className="flex min-h-12 items-start gap-2.5 rounded-xl border-[1.5px] border-border bg-panel2 px-3.5 py-2.5" data-testid="step-card">
        <span
          className="mt-0.5 flex-none rounded-md border-[1.5px] border-ol px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase tracking-wider"
          style={{ background: "var(--fam-orange-top)", color: "var(--on-fam)" }}
          data-tag={stepTag(step, index, total)}
        >
          {t(`learn.stage.tags.${stepTag(step, index, total)}`)}
        </span>
        <p aria-live={live ? "polite" : "off"} className="text-sm leading-relaxed" data-testid="narration">
          {narration}
        </p>
      </div>
      )}
    </>
  );
}

/** Segments above which the scrubber draws one continuous bar instead. */
const MAX_SEGMENTS = 48;

/** The stage scrubber: one segment per step (done, current, to come), with the real range
 * input laid over it, invisible but focusable, so keys, dragging and screen readers work as
 * before. Long traces get one continuous bar. */
function Scrubber({ step, total, children }: { step: number; total: number; children: React.ReactNode }) {
  const segs = total <= MAX_SEGMENTS;
  return (
    <span
      className={cn("relative flex h-6 min-w-0 flex-1 items-center rounded-md", total > 24 ? "gap-px" : "gap-[3px]", " has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring")}
      data-testid="scrubber"
      data-segments={segs ? total : undefined}
    >
      {segs ? (
        Array.from({ length: total }, (_, k) => (
          <i
            key={k}
            aria-hidden
            className={cn(
              "block min-w-px flex-1 rounded",
              k < step ? "h-2 bg-primary" : k === step ? "h-3.5 border-[1.5px] border-ol" : "h-2 bg-border",
            )}
            style={k === step ? { background: "var(--fam-orange-base)" } : undefined}
          />
        ))
      ) : (
        <i aria-hidden className="block h-2 flex-1 overflow-hidden rounded bg-border">
          <i className="block h-full bg-primary" style={{ width: `${total > 1 ? (step / (total - 1)) * 100 : 100}%` }} />
        </i>
      )}
      {children}
    </span>
  );
}

/** Restart, back, play/pause, forward, the timeline and the speed. */
export function PlayerControls({ player, total }: { player: Player; total: number }) {
  const { t } = useTranslation();
  const shortcuts = t("learn.controls.shortcuts");
  const control = (label: string, icon: React.ReactNode, onClick: () => void, keys: string, primary = false) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant={primary ? "default" : "outline"}
          size="icon"
          aria-label={label}
          aria-keyshortcuts={keys}
          onClick={onClick}
          className={cn("size-10 rounded-lg", primary && "w-13")}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        <span className="font-medium">{label}</span>
        <span className="block text-xs opacity-80">{shortcuts}</span>
      </TooltipContent>
    </Tooltip>
  );
  return (
    <div role="group" aria-label={t("learn.controls.label")} className="flex flex-wrap items-center gap-2.5">
      <div className="flex gap-1.5">
        {control(t("learn.controls.restart"), <RotateCcw aria-hidden className="size-4" />, player.restart, "Home")}
        {control(t("learn.controls.back"), <SkipBack aria-hidden className="size-4" />, player.back, "ArrowLeft")}
        {control(
          player.playing ? t("learn.controls.pause") : t("learn.controls.play"),
          player.playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />,
          player.toggle,
          "Space",
          true,
        )}
        {control(t("learn.controls.forward"), <SkipForward aria-hidden className="size-4" />, player.forward, "ArrowRight")}
      </div>
      <label className="flex min-w-56 flex-1 items-center gap-2.5 font-mono text-xs text-muted-foreground">
        <Scrubber step={player.step} total={total}>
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
          className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0"
        />
        </Scrubber>
        <span className="flex-none whitespace-nowrap tabular-nums" data-testid="step-label">
          {t("learn.controls.step", { step: player.step + 1, total })}
        </span>
      </label>
      <label className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {t("learn.controls.speed")}
        <select
          value={player.speed}
          onChange={(e) => {
            const s = Number(e.target.value);
            if (isSpeed(s)) player.setSpeed(s);
          }}
          className="h-9 rounded-md border bg-card px-1.5 text-foreground"
        >
          {SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export type InputRowProps = {
  def: TracerDef;
  input: LearnInput;
  presets: string[];
  values: number[];
  error: TraceError | null;
  onPreset: (id: PresetId) => boolean;
  onCustom: (texts: readonly string[]) => boolean;
  onClearError: () => void;
  /** In a popover: no rule above, and the fields on lines of their own. */
  stacked?: boolean;
};

/** Presets and "your own" input: one field per part of the input (values, a target, n,
 * or a structured topic's fields such as operations or text). */
export function InputRow({ def, input, presets, values, error, onPreset, onCustom, onClearError, stacked = false }: InputRowProps) {
  const { t } = useTranslation();
  const fields = fieldsOf(def, values);
  const [texts, setTexts] = useState<string[]>(() => fields.map((f) => f.text));
  const errorId = useId();
  const vl = valueLimits(def);
  const offered = presetIds(def).filter((p) => presets.includes(p));
  const label = (key: string) => t(`learn.input.field.${key}` as "learn.title");
  return (
    <div className={cn("flex flex-wrap items-start gap-2 text-sm", !stacked && "border-t pt-3")}>
      <span className={cn("text-muted-foreground", stacked ? "w-full" : "mt-1.5 mr-1")}>{t("learn.input.label")}</span>
      {offered.map((p) => (
        <Button
          key={p}
          type="button"
          variant="outline"
          size="sm"
          className="rounded-full"
          onClick={() => {
            onPreset(p);
            setTexts(fields.map(() => ""));
          }}
          data-preset={p}
        >
          {t(`learn.input.presets.${p}` as "learn.title")}
        </Button>
      ))}
      <form
        className={cn("flex flex-col gap-1", stacked ? "w-full pt-1" : "ml-auto")}
        onSubmit={(e) => {
          e.preventDefault();
          onCustom(texts);
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {fields.map((f, k) => {
            // Lists and text get a wide box; single numbers (n, a target, a capacity) a short one.
            const short = !["values", "ops", "text", "words", "pattern", "edges", "grid", "map", "word", "segments", "distances", "first", "second", "parents", "pairs", "points", "intervals", "items"].includes(f.key);
            return (
              <div key={f.key} className="flex items-center gap-1.5">
                <label htmlFor={`${errorId}-${f.key}`} className="text-muted-foreground">
                  {label(f.key)}
                </label>
                <input
                  id={`${errorId}-${f.key}`}
                  value={texts[k] ?? ""}
                  onChange={(e) => {
                    const next = [...texts];
                    next[k] = e.target.value;
                    setTexts(next);
                    if (error) onClearError();
                  }}
                  aria-label={
                    f.key === "values"
                      ? t("learn.input.custom_label", { min: vl.min_len, max: vl.max_len, lo: input.min, hi: input.max })
                      : f.key === "count"
                        ? t("learn.input.count_label", { lo: input.min, hi: input.max })
                        : undefined
                  }
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  placeholder={f.text}
                  className={cn(
                    "h-8 rounded-md border bg-card px-2.5 font-mono text-xs aria-invalid:border-destructive",
                    short ? "w-16" : "w-56",
                  )}
                  data-field={f.key}
                />
              </div>
            );
          })}
          <Button type="submit" size="sm" variant="secondary">
            {t("learn.input.apply")}
          </Button>
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-xs text-destructive">
            {errorText(t, error)}
          </p>
        )}
      </form>
    </div>
  );
}

export function Stage({
  def,
  step,
  total,
  player,
  maxValue,
  shared,
  ...input
}: {
  def: TracerDef;
  step: Step;
  total: number;
  player: Player;
  maxValue: number;
  shared?: [TopicView, (v: TopicView) => void];
} & Omit<InputRowProps, "def">) {
  const { t } = useTranslation();
  return (
    <section
      aria-label={t("learn.stage.label")}
      className="flex flex-col gap-3.5 rounded-2xl border bg-card p-5"
      data-testid="stage"
    >
      <StagePane def={def} step={step} instant={player.dragging} maxValue={maxValue} index={player.step} total={total} shared={shared} />
      <PlayerControls player={player} total={total} />
      <InputRow def={def} {...input} />
    </section>
  );
}

/** The stage while the Lesson tab is open (ADR 0050): the scene plays the step's stretch once.
 * No timeline, no input row and no narration, so the lesson's text is the only one. */
export function LessonStage({
  def,
  run,
  player,
  still,
  maxValue,
  shared,
}: {
  def: TracerDef;
  run: Run;
  player: LessonPlayer;
  /** Reduced motion or motion off: step by hand. */
  still: boolean;
  maxValue: number;
  shared?: [TopicView, (v: TopicView) => void];
}) {
  const { t } = useTranslation();
  const step = run.steps[player.frame];
  if (!step) return null;
  const again = player.ended && !still;
  const many = player.count > 1;
  return (
    <section
      aria-label={t("learn.stage.label")}
      className="flex flex-col gap-3.5 rounded-2xl border bg-card p-5"
      data-testid="lesson-stage"
      data-frame={player.frame}
    >
      {/* Another input is another scene: its blocks must not glide over from the last one. */}
      <StagePane key={run.input.join()} def={def} step={step} instant={false} maxValue={maxValue} quiet shared={shared} />
      <div role="group" aria-label={t("learn.lesson.controls")} className="flex min-h-10 flex-wrap items-center gap-2">
        {(still || !player.playing) && many && (
          <Button type="button" variant="outline" size="icon" className="size-10" aria-label={t("learn.controls.back")} aria-keyshortcuts="ArrowLeft" disabled={player.asking || player.at === 0} onClick={() => player.act("back")}>
            <SkipBack aria-hidden className="size-4" />
          </Button>
        )}
        {!still && (
          <Button type="button" variant="outline" className="h-10" aria-keyshortcuts="Space" disabled={player.asking} onClick={() => player.act("toggle")} data-testid="lesson-play">
            {again ? <RotateCcw aria-hidden className="size-4" /> : player.playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
            {again ? t("learn.lesson.again") : player.playing ? t("learn.controls.pause") : t("learn.controls.play")}
          </Button>
        )}
        {(still || !player.playing) && many && (
          <Button type="button" variant="outline" size="icon" className="size-10" aria-label={t("learn.controls.forward")} aria-keyshortcuts="ArrowRight" disabled={player.asking || player.at >= player.count - 1} onClick={() => player.act("forward")}>
            <SkipForward aria-hidden className="size-4" />
          </Button>
        )}
        {many && !player.asking && (
          <span className="font-mono text-xs text-muted-foreground" data-testid="lesson-picture">
            {t("learn.lesson.picture", { at: player.at + 1, total: player.count })}
          </span>
        )}
      </div>
    </section>
  );
}
