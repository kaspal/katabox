import { useTranslation } from "react-i18next";
import { splitConstraints } from "./constraints";
import { PatternLessonPill } from "@/components/PatternPill";
import { Link } from "@tanstack/react-router";
import type { ProblemView } from "@/bindings";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, FileText, History, Lightbulb, ListChecks, Lock, NotebookPen, Table2 } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { usePatternLabel, useTagLabel } from "@/components/Semantic";
import { Markdown } from "@/workspace/problem/Markdown";
import { HintsTab } from "@/workspace/problem/HintsTab";
import { EditorialTab } from "@/workspace/problem/EditorialTab";
import { SubmissionsTab } from "@/workspace/problem/SubmissionsTab";
import { NotesTab } from "@/workspace/problem/NotesTab";
import { HistoryTab } from "@/workspace/problem/HistoryTab";
import { SchemaPanel } from "@/workspace/sql/SchemaPanel";
import type { Language } from "@/bindings";

export const PROBLEM_TABS = ["description", "hints", "editorial", "submissions", "notes", "history"] as const;
/** `schema`: the Tables tab of an SQL problem (ADR 0031), right after the description. */
export type ProblemTab = (typeof PROBLEM_TABS)[number] | "schema";

const TAB_ICON: Record<ProblemTab, typeof FileText> = {
  description: FileText,
  schema: Table2,
  hints: Lightbulb,
  editorial: BookOpen,
  submissions: ListChecks,
  notes: NotebookPen,
  history: History,
};

/** The time limit for the editor's language (ADR 0017), adjusted to this machine. */
function TimeLimit({ problem, language }: { problem: ProblemView; language: Language | null }) {
  const { t } = useTranslation();
  const limit = problem.time_limits.find((l) => l.language === language);
  const scaled = Math.abs(problem.time_scale - 1) >= 0.005;
  return (
    <>
      <dt>
        {limit && language
          ? t("workspace.limits.timeFor", { language: t(`languages.${language}`) })
          : t("workspace.limits.time")}
      </dt>
      <dd className="tabular-nums" data-testid="time-limit">
        {limit ? limit.time_limit_ms : problem.time_limit_ms} ms
        {scaled && (
          <Link to="/settings" search={{ section: "languages" }} className="ml-2 underline-offset-2 hover:underline">
            {t("workspace.limits.scaled", { factor: problem.time_scale.toFixed(2) })}
          </Link>
        )}
      </dd>
    </>
  );
}

/** Tabs hidden in review mode (ADR 0019) or during a mock interview (ADR 0020). */
export type PaneLocks = { tabs: ProblemTab[]; reason: "review" | "interview" | "kata" };

function LockedNote({ reason }: { reason: PaneLocks["reason"] }) {
  const { t } = useTranslation();
  return (
    <p
      className="flex items-center gap-2 text-sm text-muted-foreground"
      data-testid={`${reason}-locked`}
    >
      <Lock aria-hidden className="size-4" />
      {reason === "review"
        ? t("practice.review.locked")
        : reason === "kata"
          ? t("kata.locked")
          : t("practice.interview.locked")}
    </p>
  );
}

export function ProblemPane({
  problem,
  currentCode,
  currentLanguage,
  onRestored,
  locks = null,
  openTab = null,
  editorialExtra,
}: {
  problem: ProblemView;
  currentCode: string | null;
  currentLanguage: Language | null;
  onRestored: (language: Language) => void;
  /** Tabs that show a "locked" note instead of their content. */
  locks?: PaneLocks | null;
  /** Switch to this tab (a new `n` each time it's asked, e.g. by the tutor's "Open the hints"). */
  openTab?: { tab: ProblemTab; n: number } | null;
  /** Under an unlocked editorial (the AI tutor's "Explain the editorial"). */
  editorialExtra?: (text: string) => ReactNode;
}) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<string>("description");
  // A request made before this problem opened is not for it.
  const handled = useRef(openTab?.n ?? 0);
  useEffect(() => {
    if (openTab && openTab.n !== handled.current) {
      handled.current = openTab.n;
      setCurrent(openTab.tab);
    }
  }, [openTab]);
  const locked = (tab: ProblemTab) => locks?.tabs.includes(tab) === true;
  const note = locks ? <LockedNote reason={locks.reason} /> : null;
  const patternLabel = usePatternLabel();
  const tagLabel = useTagLabel();
  const tabs: readonly ProblemTab[] =
    problem.mode === "sql" ? ["description", "schema", ...PROBLEM_TABS.slice(1)] : PROBLEM_TABS;
  return (
    <Tabs value={current} onValueChange={setCurrent} className="@container flex h-full min-h-0 flex-col gap-0">
      {/* Narrow panes show icons only (with a tooltip and an accessible name); never overflow. */}
      <TabsList
        aria-label={t("workspace.tabs.label")}
        className="mx-2 mt-2 h-8 w-auto max-w-full justify-start"
        data-testid="problem-tabs"
      >
        {tabs.map((tab) => {
          const Icon = TAB_ICON[tab];
          const label = t(`workspace.tabs.${tab}`);
          return (
            <Tooltip key={tab}>
              <TooltipTrigger asChild>
                <TabsTrigger
                  value={tab}
                  aria-label={label}
                  className="group min-w-0 gap-1 px-2 text-xs"
                  data-tour={tab === "hints" ? "hints" : undefined}
                >
                  <Icon aria-hidden className="size-3.5 shrink-0" />
                  {/* Narrow panes show icons only, except the active tab's name (aria-selected: the tooltip owns data-state). */}
                  <span
                    className="hidden truncate group-aria-selected:inline @[34rem]:inline"
                    data-tab-label
                  >
                    {label}
                  </span>
                </TabsTrigger>
              </TooltipTrigger>
              <TooltipContent className="@[34rem]:hidden">{label}</TooltipContent>
            </Tooltip>
          );
        })}
      </TabsList>
      <div className="min-h-0 flex-1 overflow-auto p-4">
        <TabsContent value="description" className="space-y-4">
          <Statement text={problem.statement} trust={problem.pack ? "pack" : "app"} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
            <TimeLimit problem={problem} language={currentLanguage} />
            <dt>{t("workspace.limits.memory")}</dt>
            <dd className="tabular-nums">{problem.memory_mb} MB</dd>
            <dt>{t("pattern.label")}</dt>
            <dd>
              <PatternLessonPill pattern={problem.pattern} label={patternLabel(problem.pattern)} />
            </dd>
            <dt>{t("library.columns.tags")}</dt>
            <dd>{problem.tags.map(tagLabel).join(", ")}</dd>
          </dl>
        </TabsContent>
        {problem.mode === "sql" && (
          <TabsContent value="schema">
            <SchemaPanel problem={problem} />
          </TabsContent>
        )}
        <TabsContent value="hints">
          {locked("hints") ? note : <HintsTab problem={problem} />}
        </TabsContent>
        <TabsContent value="editorial">
          {locked("editorial") ? note : <EditorialTab problemId={problem.id} pack={problem.pack !== null} extra={editorialExtra} />}
        </TabsContent>
        <TabsContent value="submissions">
          {locked("submissions") ? note : <SubmissionsTab problemId={problem.id} />}
        </TabsContent>
        <TabsContent value="notes" className="h-full">
          {locked("notes") ? note : <NotesTab problemId={problem.id} />}
        </TabsContent>
        <TabsContent value="history">
          {locked("history") ? (
            note
          ) : (
          <HistoryTab
            problemId={problem.id}
            currentCode={currentCode}
            currentLanguage={currentLanguage}
            onRestored={onRestored}
          />
          )}
        </TabsContent>
      </div>
    </Tabs>
  );
}

/** The statement, with its constraints list shown as chips (Stage K5; the text is unchanged). */
function Statement({ text, trust }: { text: string; trust: "pack" | "app" }) {
  const split = splitConstraints(text);
  if (!split) return <Markdown text={text} trust={trust} />;
  return (
    <>
      <Markdown text={split.before} trust={trust} />
      <section aria-labelledby="statement-constraints" className="space-y-2">
        <h3 id="statement-constraints" className="font-semibold">
          {split.heading}
        </h3>
        <ul className="flex flex-wrap gap-1.5" data-testid="constraint-chips">
          {split.items.map((item, k) => (
            <li
              key={k}
              className="rounded-full border-[1.5px] border-border bg-chip px-2.5 py-0.5 font-mono text-xs [&_p]:inline [&_p]:m-0"
            >
              <Markdown text={item} trust={trust} />
            </li>
          ))}
        </ul>
      </section>
      {split.after.trim() && <Markdown text={split.after} trust={trust} />}
    </>
  );
}
