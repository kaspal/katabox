import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { useLearnByPattern } from "@/lib/queries";
import { ExamplePicture } from "@/problems/ExamplePicture";
import { WORK_TAB } from "@/workspace/results/ResultsPane";
import { showsTest, splitConstraints, splitExamples, type StatementExample } from "./constraints";
import { Link } from "@tanstack/react-router";
import type { ProblemView } from "@/bindings";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTagLabel } from "@/components/Semantic";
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

/** The time limit for the editor's language (ADR 0017), adjusted to this machine, and the
 * memory; then the way to the animated idea. */
function Limits({ problem, language }: { problem: ProblemView; language: Language | null }) {
  const { t, i18n } = useTranslation();
  const topic = useLearnByPattern().data?.find((p) => p.pattern === problem.pattern)?.topics[0];
  const limit = problem.time_limits.find((l) => l.language === language);
  const scaled = Math.abs(problem.time_scale - 1) >= 0.005;
  const seconds = new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 2 }).format((limit ? limit.time_limit_ms : problem.time_limit_ms) / 1000);
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <p className="text-muted-foreground">
        <span className="tabular-nums" data-testid="time-limit">
          {limit && language ? `${t(`languages.${language}`)}: ` : ""}
          {t("workspace.limits.seconds", { s: seconds })}
          {scaled && (
            <>
              {" "}
              <Link to="/settings" search={{ section: "languages" }} className="underline decoration-dotted underline-offset-2 hover:decoration-solid" title={t("workspace.limits.scaled", { factor: problem.time_scale.toFixed(2) })} aria-label={t("workspace.limits.scaled", { factor: problem.time_scale.toFixed(2) })}>
                {t("workspace.limits.here", { factor: problem.time_scale.toFixed(2) })}
              </Link>
            </>
          )}
        </span>
        , {problem.memory_mb} MB
      </p>
      {topic && (
        <Link to="/learn/$subject/$topic" params={{ subject: topic.subject, topic: topic.id }} title={`${t("learn.patternLinks.prefix")} ${topic.title}`} className="-my-1.5 inline-flex min-h-8 items-center rounded-md font-semibold text-link hover:underline" data-testid="pattern-lesson">
          {t("workspace.animated.label")}
        </Link>
      )}
    </div>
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
  const tagLabel = useTagLabel();
  const tabs: readonly ProblemTab[] =
    problem.mode === "sql" ? ["description", "schema", ...PROBLEM_TABS.slice(1)] : PROBLEM_TABS;
  return (
    <Tabs value={current} onValueChange={setCurrent} className="@container flex h-full min-h-0 flex-col gap-0">
      {/* Whole words always; where they do not fit in one line, they take two. */}
      <TabsList aria-label={t("workspace.tabs.label")} className="h-auto flex-none flex-wrap justify-start gap-0.5 px-2 pt-3 pb-1 low:pt-1.5" data-testid="problem-tabs">
        {tabs.map((tab) => (
          <TabsTrigger key={tab} value={tab} className={cn(WORK_TAB, "px-[9px] text-[13px] max-[1279px]:px-2")} data-tour={tab === "hints" ? "hints" : undefined}>
            {t(`workspace.tabs.${tab}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="relative min-h-0 flex-1 overflow-auto px-[22px] pt-3 pb-5 max-[1279px]:px-4">
        <TabsContent value="description" className="flex min-h-full flex-col gap-4 data-[state=inactive]:hidden">
          <Statement problem={problem} />
          <div className="mt-auto space-y-1.5 border-t border-card-line pt-3.5 text-[13px]">
            <Limits problem={problem} language={currentLanguage} />
            <p className="text-muted-foreground">
              {t("library.columns.tags")}: {problem.tags.map(tagLabel).join(", ")}
            </p>
          </div>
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

/** The statement: its text, the examples in one box, and the constraints as chips. The words
 * are the statement's own, in its order. */
function Statement({ problem }: { problem: ProblemView }) {
  const trust = problem.pack ? "pack" : "app";
  const split = useMemo(() => splitExamples(problem.statement), [problem.statement]);
  if (!split) return <Constraints text={problem.statement} trust={trust} />;
  return (
    <>
      {split.before.trim() && <Constraints text={split.before} trust={trust} />}
      <Examples problem={problem} examples={split.examples} trust={trust} />
      {split.after.trim() && <Constraints text={split.after} trust={trust} />}
    </>
  );
}

function Examples({ problem, examples, trust }: { problem: ProblemView; examples: StatementExample[]; trust: "pack" | "app" }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(String(examples[0]!.n));
  return (
    <Tabs value={open} onValueChange={setOpen} className="gap-0 overflow-hidden rounded-card border border-card-line bg-accent" data-testid="statement-examples">
      <TabsList className="flex h-auto w-full flex-wrap gap-1 p-2.5 pb-0" aria-label={t("workspace.examples")}>
        {examples.map((e) => (
          <TabsTrigger key={e.n} value={String(e.n)} className="h-[38px] flex-1 px-1 text-[13px]">
            {e.heading}
          </TabsTrigger>
        ))}
      </TabsList>
      {examples.map((e) => {
        const at = problem.public_tests.findIndex((x) => x.index === e.n), test = problem.public_tests[at];
        return (
          <TabsContent key={e.n} value={String(e.n)}>
            {test && showsTest(e.body, test) && <ExamplePicture problem={problem} index={at} words={false} className="h-[196px] bg-transparent" />}
            <div className="px-[18px] pt-1 pb-3.5 text-[15px]">
              <Markdown text={e.body} trust={trust} className={cn("[&_pre]:my-2 [&_pre]:border-0 [&_pre]:bg-transparent [&_pre]:p-0", problem.mode === "function" && "[&_pre]:whitespace-pre-wrap [&_pre]:[overflow-wrap:anywhere]")} />
            </div>
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

function Constraints({ text, trust }: { text: string; trust: "pack" | "app" }) {
  const split = splitConstraints(text);
  if (!split) return <Markdown text={text} trust={trust} />;
  return (
    <>
      {split.before.trim() && <Markdown text={split.before} trust={trust} />}
      <section aria-labelledby="statement-constraints" className="space-y-2">
        <h3 id="statement-constraints" className="text-[13px] font-semibold text-muted-foreground">
          {split.heading}
        </h3>
        <ul className="flex flex-wrap gap-1.5" data-testid="constraint-chips">
          {split.items.map((item, k) => (
            <li key={k} className="rounded-md bg-chip px-2.5 py-1 font-mono text-[13px] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[13px] [&_p]:m-0 [&_p]:inline">
              <Markdown text={item} trust={trust} />
            </li>
          ))}
        </ul>
      </section>
      {split.after.trim() && <Markdown text={split.after} trust={trust} />}
    </>
  );
}
