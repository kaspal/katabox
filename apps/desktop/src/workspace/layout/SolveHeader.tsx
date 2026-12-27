// The solve page's header (ADR 0052, mockup N5): the way back and what the problem is at the
// left; lists, review, layouts, language, Run and Submit at the right. Where it gets narrow,
// what is used less goes into "More".
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, Ellipsis, Languages, ListPlus, Loader2, Maximize2, Minimize2, Play, RotateCcw, Send } from "lucide-react";
import type { Language, ProblemView } from "@/bindings";
import { AssistedLabel, useAssistedSet } from "@/components/AssistedLabel";
import { PatternLessonLink } from "@/components/PatternPill";
import { DifficultyLabel, FixLabel, ModeLabel, PackLabel, StatusIcon, usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useMedia } from "@/lib/media";
import { useReviewActions, useReviewState } from "@/lib/practice";
import { SolveInMenu, targetsFor, sourceFor } from "@/practice/crossLanguage";
import { FocusTimer } from "@/practice/focus";
import { InterviewTimer } from "@/practice/interview";
import { AddToListMenu, formatDay, useAddToList } from "@/practice/shared";
import { ScriptModeToggle, type ScriptMode } from "@/workspace/editor/ScriptMode";
import { LayoutSwitch } from "./LayoutSwitch";
import type { WorkLayout } from "./layouts";

export const KEYS = { run: "Ctrl+'", submit: "Ctrl+Enter", focus: "Ctrl+Shift+F" };
/** Below this the header has no room for everything (the menu's 96 px are not the page's). */
const TIGHT = "(max-width: 1559px)", TIGHT_LONG = "(max-width: 1799px)";
const TALL = "h-[46px] rounded-xl low:h-10 max-[1279px]:h-10";

export type SolveHeaderProps = {
  problem: ProblemView;
  /** Solved in at least one language (unknown in an interview). */
  solved: boolean;
  focus: boolean;
  onFocus: () => void;
  layout: WorkLayout;
  onLayout: (l: WorkLayout) => void;
  language: Language | null;
  allowed: readonly Language[];
  /** The language's runtime is not installed. */
  missing: (l: Language) => boolean;
  onLanguage: (l: Language) => void;
  onInstall: (l: Language) => void;
  script: ScriptMode;
  onScript: (m: ScriptMode) => void;
  /** Languages with an accepted solution, for "Solve in…"; empty where it is not offered. */
  solvedIn: Language[];
  onSolveIn: (from: Language, to: Language) => void;
  busy: boolean;
  running: "run" | "submit" | null;
  ready: boolean;
  onRun: () => void;
  /** Left out in an AI interview: the interviewer's tab has the one Submit. */
  onSubmit: (() => void) | null;
};

export function SolveHeader(p: SolveHeaderProps) {
  const { t, i18n } = useTranslation();
  // Spanish and Portuguese words are longer.
  const tight = useMedia(i18n.language === "en" ? TIGHT : TIGHT_LONG);
  const pattern = usePatternLabel()(p.problem.pattern);
  const assisted = useAssistedSet().has(p.problem.id);
  return (
    <header className="flex flex-none items-center gap-2" data-testid="solve-header">
      {!p.focus && (
        <Tip label={t("workspace.back")}>
          <Button asChild variant="secondary" className={`${TALL} w-[46px] flex-none px-0 low:w-10 max-[1279px]:w-10`}>
            <Link to="/library" aria-label={t("workspace.back")}>
              <ArrowLeft aria-hidden className="size-5" />
            </Link>
          </Button>
        </Tip>
      )}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5 pl-1.5">
        <h1 className="min-w-0 text-[21px] leading-tight font-[750] max-[1279px]:text-lg">{p.problem.title}</h1>
        {p.solved && <StatusIcon status="solved" />}
        <DifficultyLabel difficulty={p.problem.difficulty} className="font-bold" />
        <PatternLessonLink pattern={p.problem.pattern} label={pattern} className="narrow:hidden" />
        <ModeLabel mode={p.problem.mode} />
        <FixLabel fix={p.problem.fix} />
        <PackLabel pack={p.problem.pack} />
        {assisted && <AssistedLabel />}
      </div>
      {p.focus && <InterviewTimer place="header" />}
      {p.focus && <FocusTimer place="header" />}
      {tight ? <More {...p} /> : <Extras {...p} />}
      <LayoutSwitch value={p.layout} onChange={p.onLayout} />
      <Tip label={`${t(p.focus ? "workspace.focusExit" : "workspace.focusEnter")} (${KEYS.focus})`}>
        <Button
          variant="ghost"
          size="icon"
          className="flex-none"
          onClick={p.onFocus}
          aria-pressed={p.focus}
          aria-label={`${t(p.focus ? "workspace.focusExit" : "workspace.focusEnter")} (${KEYS.focus})`}
        >
          {p.focus ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
        </Button>
      </Tip>
      <Select
        value={p.language ?? undefined}
        onValueChange={(v) => {
          const l = v as Language;
          // Not installed: offer to install instead of switching to a dead end.
          if (p.missing(l)) p.onInstall(l);
          else p.onLanguage(l);
        }}
        disabled={p.busy}
      >
        <SelectTrigger className={`${TALL} w-auto flex-none gap-2 border-card-line bg-chip px-4 font-semibold hover:bg-chip-hover data-[size=default]:h-[46px] low:data-[size=default]:h-10 max-[1279px]:px-3 max-[1279px]:data-[size=default]:h-10`} aria-label={t("workspace.language")}>
          <SelectValue placeholder={t("common.loading")} />
        </SelectTrigger>
        <SelectContent>
          {p.allowed.map((l) => (
            <SelectItem key={l} value={l}>
              {t(`languages.${l}`)}
              {p.missing(l) && <span className="text-xs text-muted-foreground"> · {t("install.notInstalled")}</span>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Tip label={KEYS.run}>
        <Button variant="secondary" className={`${TALL} px-[18px] max-[1279px]:px-3.5`} onClick={p.onRun} disabled={!p.ready} aria-keyshortcuts="Control+'" data-tour="run">
          {p.running === "run" ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
          {t("workspace.run")}
        </Button>
      </Tip>
      {p.onSubmit && (
        <Tip label={KEYS.submit}>
          <Button className={`${TALL} px-6 max-[1279px]:px-4`} onClick={p.onSubmit} disabled={!p.ready} aria-keyshortcuts="Control+Enter" data-tour="submit">
            {p.running === "submit" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            {t("workspace.submit")}
          </Button>
        </Tip>
      )}
    </header>
  );
}

function Tip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

/** The date it comes back, in the queue; else null (and `add` puts it there). */
function useReview(problem: string) {
  const { t, i18n } = useTranslation();
  const state = useReviewState(problem), actions = useReviewActions();
  return {
    queued: state.data ? t("practice.review.on", { date: formatDay(state.data.due_on, i18n.language) }) : null,
    add: state.data === null ? () => actions.add.mutate(problem) : null,
  };
}

/** With room: everything in view. */
function Extras(p: SolveHeaderProps) {
  const { t } = useTranslation();
  const review = useReview(p.problem.id);
  return (
    <>
      {p.solvedIn.length > 0 && <SolveInMenu solved={p.solvedIn} current={p.language} onPick={p.onSolveIn} />}
      <AddToListMenu problem={p.problem.id} size="sm" />
      {review.queued ? (
        <span className="inline-flex flex-none items-center gap-1.5 px-2 text-[13px] text-muted-foreground" data-testid="review-queued">
          <RotateCcw aria-hidden className="size-4" />
          {review.queued}
        </span>
      ) : (
        review.add && (
          <Button variant="secondary" className={`${TALL} px-[18px]`} onClick={review.add}>
            <RotateCcw aria-hidden />
            {t("practice.review.add")}
          </Button>
        )
      )}
      {p.language === "typescript" && <ScriptModeToggle mode={p.script} onChange={p.onScript} disabled={p.busy} />}
    </>
  );
}

/** Without: the same things in one menu. */
function More(p: SolveHeaderProps) {
  const { t } = useTranslation();
  const review = useReview(p.problem.id), lists = useAddToList(p.problem.id);
  const targets = targetsFor(p.solvedIn, p.language);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" className={`${TALL} px-3.5`} aria-label={t("workspace.more")} title={t("workspace.more")} data-testid="solve-more">
            <Ellipsis aria-hidden className="size-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ListPlus aria-hidden />
              {t("practice.lists.addTo")}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-56">{lists.items}</DropdownMenuSubContent>
          </DropdownMenuSub>
          {review.queued ? (
            <DropdownMenuItem disabled data-testid="review-queued">
              <RotateCcw aria-hidden />
              {review.queued}
            </DropdownMenuItem>
          ) : (
            review.add && (
              <DropdownMenuItem onSelect={review.add}>
                <RotateCcw aria-hidden />
                {t("practice.review.add")}
              </DropdownMenuItem>
            )
          )}
          {targets.length > 0 && (
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <Languages aria-hidden />
                {t("practice.crossLang.solveIn")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {targets.map((to) => (
                  <DropdownMenuItem key={to} onSelect={() => p.onSolveIn(sourceFor(p.solvedIn, p.language, to)!, to)}>
                    {t(`languages.${to}`)}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          )}
          {p.language === "typescript" && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel title={t("workspace.script.hint")}>{t("workspace.script.label")}</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={p.script} onValueChange={(v) => p.onScript(v as ScriptMode)}>
                <DropdownMenuRadioItem value="js" disabled={p.busy}>
                  {t("workspace.script.js")}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="ts" disabled={p.busy}>
                  {t("workspace.script.ts")}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {lists.dialog}
    </>
  );
}
