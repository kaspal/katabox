// Practice (ADR 0052, mockup A5): the daily kata, a mock interview, what gets rusty, reviews,
// the focus timer, the study plan and the classroom. The rules are kb-app's; what is running
// or done today shows instead of its start.
import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { ArrowRight, Bot, Check, Clock, Ellipsis, Flame, Play, SlidersHorizontal, Square, Trash2 } from "lucide-react";
import type { KataView, RustyProblem } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, CardTitle, Page, SideBox } from "@/components/parts";
import { usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { useKataOptions, useKataOverview } from "@/lib/kata";
import { formatClock, useInterviewActive, useInterviews } from "@/lib/modes";
import { usePlan } from "@/lib/plan";
import { useReviewActions, useReviewsDue } from "@/lib/practice";
import { usePrefs } from "@/lib/prefs";
import { useReviewSummary } from "@/lib/progress";
import { useAiInterview } from "@/lib/queries";
import { useToday } from "@/lib/today";
import { cn } from "@/lib/utils";
import Showcase from "@/learn/thumb/Showcase";
import { useClassImport } from "@/practice/classImport";
import { FocusCard, useFocusActions, useFocusBreak, useFocusPhase, useFocusWork } from "@/practice/focus";
import { InterviewSetup } from "@/practice/InterviewSetup";
import { useRemaining } from "@/practice/interview";
import { KataClock } from "@/practice/kata";
import { KataMenus } from "@/practice/KataMenus";
import { openProblem, useStartKata } from "@/practice/kataStart";
import { formatDay } from "@/practice/shared";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/** The kata's picture: towers of different heights being put in order. */
const PICTURE = "selection-sort", TOWERS = [27, 43, 3, 38, 9, 55, 10, 18];

export function Practice() {
  const { t } = useTranslation();
  const kata = useStartKata();
  return (
    <Page title={t("practice.hub.title")} lead={t("practice.hub.lead")}>
      <div className="grid gap-5 min-[1180px]:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] low:gap-3">
        <DailyKata kata={kata} />
        <MockInterview />
      </div>
      <Rusty kata={kata} />
      <div className="grid flex-1 gap-5 min-[700px]:grid-cols-2 min-[1280px]:grid-cols-4 low:gap-3">
        <Reviews />
        <Focus />
        <Plan />
        <ClassroomCard />
      </div>
    </Page>
  );
}

function DailyKata({ kata }: { kata: ReturnType<typeof useStartKata> }) {
  const { t, i18n } = useTranslation();
  const options = useKataOptions(), overview = useKataOverview();
  const o = options.data, streak = overview.data?.streak ?? 0;
  const running = o?.running ?? null, done = o?.daily_session ?? null;
  const names = (view: { title: string }[]) => new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(view.map((p) => p.title));
  return (
    <Card aria-label={t("kata.daily.title")} className="relative min-h-[398px] overflow-hidden low:min-h-[330px]" data-testid="kata-daily">
      <Showcase topic={PICTURE} input={TOWERS} className="absolute inset-0">
        <div data-side className="absolute inset-y-0 left-0 flex w-[min(412px,58%)] flex-col items-start justify-end pb-[30px] pl-8 low:pb-5 narrow:pl-6">
          {streak > 0 && (
            <p className="mb-1.5 flex items-center gap-2 font-semibold text-verdict-error" data-testid="kata-streak">
              <Flame aria-hidden className="size-[18px]" />
              {t("practice.hub.kata.inRow", { count: streak })}
            </p>
          )}
          <h2 className="text-[36px] leading-tight font-[780] tracking-[-0.025em] narrow:text-[30px]">{running ? t("kata.running") : t("kata.daily.title")}</h2>
          {options.isPending ? (
            <Skeleton className="mt-3 h-28 w-full" />
          ) : options.isError ? (
            <ErrorNotice error={options.error} />
          ) : running ? (
            <Running view={running} />
          ) : o!.daily.length === 0 ? (
            <>
              <p className="mt-2.5 mb-5 text-base text-muted-foreground">{t("kata.daily.none")}</p>
              <Button asChild size="lg" className="h-[50px] px-6">
                <Link to="/library">
                  {t("practice.hub.kata.find")}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </>
          ) : done ? (
            <>
              <p className="mt-2.5 mb-5 flex items-start gap-2 text-base text-muted-foreground" data-testid="kata-daily-done">
                <Check aria-hidden className="mt-1 size-4 flex-none text-verdict-accepted" />
                {t("kata.daily.done", { solved: done.solved, total: done.problems.length })}
              </p>
              <Button asChild size="lg" variant="secondary" className="h-[50px] px-6">
                <Link to="/kata">{t("practice.hub.kata.see")}</Link>
              </Button>
            </>
          ) : (
            <>
              <p className="mt-2.5 mb-5 text-base text-muted-foreground">{t("practice.hub.kata.today", { count: o!.daily.length, problems: names(o!.daily) })}</p>
              <Button size="lg" className="h-[50px] px-6" onClick={() => void kata.start("daily", null)} disabled={kata.busy}>
                <Play aria-hidden />
                {t("practice.hub.kata.start")}
              </Button>
            </>
          )}
          {kata.error !== null && (
            <div className="mt-3 w-full">
              <ErrorNotice error={kata.error} />
            </div>
          )}
        </div>
      </Showcase>
    </Card>
  );
}

function Running({ view }: { view: KataView }) {
  const { t } = useTranslation();
  const next = openProblem(view);
  return (
    <div data-testid="kata-running">
      <p className="mt-2.5 mb-3 text-base text-muted-foreground">{t("practice.hub.kata.progress", { solved: view.solved, total: view.problems.length })}</p>
      <div className="mb-5">
        <KataClock view={view} />
      </div>
      <div className="flex flex-wrap gap-2.5">
        {next && (
          <Button asChild size="lg" className="h-[50px] px-6">
            <Link to="/problems/$problemId" params={{ problemId: next.id }} search={{ kata: view.started_at }}>
              <Play aria-hidden />
              {t("practice.hub.continue")}
            </Link>
          </Button>
        )}
        <Button asChild size="lg" variant="secondary" className="h-[50px]">
          <Link to="/kata">{t("practice.hub.kata.see")}</Link>
        </Button>
      </div>
    </div>
  );
}

function MockInterview() {
  const { t } = useTranslation();
  const active = useInterviewActive(), past = useInterviews(), ai = useAiInterview(!!active.data);
  const remaining = useRemaining(active.data?.ends_at ?? null);
  const [error, setError] = useState<unknown>(null);
  const last = past.data?.[0];
  return (
    <Card aria-label={t("practice.interview.title")} className="flex flex-col gap-3 px-7 py-[22px]">
      <div>
        <h2 className="text-[22px] leading-snug font-bold">{t("practice.interview.title")}</h2>
        <p className="mt-1.5 text-muted-foreground">{t("practice.hub.interview.lead")}</p>
      </div>
      {error !== null && <ErrorNotice error={error} />}
      {active.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : active.isError ? (
        <ErrorNotice error={active.error} />
      ) : active.data ? (
        <div className="flex flex-1 flex-col gap-3" data-testid="interview-running">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[34px] leading-none font-bold tabular-nums">{formatClock(remaining ?? active.data.remaining_s)}</span>
            <span className="text-muted-foreground">{t("practice.interview.running")}</span>
            {ai.data && (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-chip px-2.5 py-1 text-[13px]">
                <Bot aria-hidden className="size-4" />
                {t("interviewer.label")}
              </span>
            )}
          </div>
          <ul className="flex flex-col gap-2">
            {active.data.problems.map((p) => (
              <li key={p.id}>
                <Link to="/problems/$problemId" params={{ problemId: p.id }} className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-card-line bg-accent px-4 py-2 font-semibold hover:bg-chip">
                  {p.title}
                  <ArrowRight aria-hidden className="size-4 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
          <Button asChild size="lg" className="mt-auto h-[50px] self-start px-6">
            <Link to="/interview">{t("practice.hub.interview.open")}</Link>
          </Button>
        </div>
      ) : (
        <InterviewSetup
          onError={setError}
          note={
            last && (
              <Link to="/interview" className="inline-flex min-h-8 items-center text-muted-foreground hover:text-foreground hover:underline" data-testid="interview-last">
                {t("practice.hub.interview.last", { solved: last.solved, total: last.problems.length })}
              </Link>
            )
          }
        />
      )}
    </Card>
  );
}

const TOWER = 74, SHOWN = 8;
/** The longer ago, the lower; a problem never practised again stands lowest. */
export function towerOf(days: number | null): { height: number; tone: "far" | "mid" | "near" } {
  const d = days ?? Infinity;
  return { height: Math.max(12, Math.min(70, Math.round(TOWER - d * 1.35))), tone: d > 25 ? "far" : d > 12 ? "mid" : "near" };
}
const TONE = { far: "bg-(--age-far)", mid: "bg-(--age-mid)", near: "bg-(--age-near)" };

function Rusty({ kata }: { kata: ReturnType<typeof useStartKata> }) {
  const { t } = useTranslation();
  const overview = useKataOverview(), options = useKataOptions();
  const rusty = overview.data?.rusty ?? [];
  return (
    <Card aria-labelledby="rusty-title" className="px-[26px] py-5 low:py-4" data-testid="practice-rusty">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <CardTitle id="rusty-title">{t("practice.hub.rusty.title")}</CardTitle>
        <p className="min-w-0 flex-1 text-muted-foreground">{rusty.length > 0 && t("practice.hub.rusty.lead")}</p>
        <Button asChild variant="ghost" className="h-[42px]">
          <Link to="/kata">{t("practice.hub.rusty.past")}</Link>
        </Button>
        <KataMenus options={options.data} busy={kata.busy} onStart={(kind, source) => void kata.start(kind, source)} />
      </div>
      {overview.isPending ? (
        <Skeleton className="mt-4 h-[156px] w-full" />
      ) : overview.isError ? (
        <ErrorNotice error={overview.error} />
      ) : rusty.length === 0 ? (
        <p className="mt-4 text-muted-foreground">{t(options.data?.daily.length === 0 ? "practice.hub.rusty.nothingYet" : "kata.rusty.none")}</p>
      ) : (
        <ul className="mt-4 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(148px,1fr))]">
          {rusty.slice(0, SHOWN).map((r) => (
            <RustyTile key={r.problem_id} r={r} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function RustyTile({ r }: { r: RustyProblem }) {
  const { t } = useTranslation();
  const pattern = usePatternLabel()(r.pattern), tower = towerOf(r.days);
  return (
    <li>
      <Link to="/problems/$problemId" params={{ problemId: r.problem_id }} className="flex h-full flex-col rounded-[18px] border border-card-line bg-accent px-4 pt-3 pb-3.5 hover:bg-chip" title={`${pattern}. ${t("kata.rusty.score", { score: r.rusty })}. ${t("kata.rusty.scoreHelp")}`}>
        <span aria-hidden className="flex h-[74px] items-end low:h-11">
          <span className={cn("block w-full rounded-[9px] hc:border hc:border-foreground low:max-h-11", TONE[tower.tone])} style={{ height: tower.height }} data-tone={tower.tone} />
        </span>
        <span className="mt-2.5 block leading-tight font-semibold">{r.title}</span>
        <span className="block text-[13px] text-muted-foreground">{r.days === null ? t("kata.rusty.never") : t("kata.rusty.days", { count: r.days })}</span>
      </Link>
    </li>
  );
}

/** One of the four small cards: what stands, and one thing to do. */
function Small({ title, testId, busy, error, children, action }: { title: string; testId: string; busy?: boolean; error?: unknown; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <SideBox title={title} data-testid={testId} className="gap-2">
      {busy ? <Skeleton className="h-10 w-full" /> : error ? <ErrorNotice error={error} /> : <div className="text-muted-foreground">{children}</div>}
      {!busy && !error && <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">{action}</div>}
    </SideBox>
  );
}
const SMALL = "h-[42px] px-[18px]";

function Reviews() {
  const { t } = useTranslation();
  const due = useReviewsDue(), summary = useReviewSummary(), actions = useReviewActions();
  const now = due.data ?? [], soon = summary.data?.next_7_days ?? 0;
  return (
    <Small
      title={t("practice.hub.reviews.title")}
      testId="practice-reviews"
      busy={due.isPending}
      error={due.error}
      action={
        now.length > 0 ? (
          <>
            <Button asChild variant="secondary" className={SMALL}>
              <Link to="/problems/$problemId" params={{ problemId: now[0]!.problem.id }} search={{ review: true }}>
                {t("practice.hub.reviews.now")}
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t("home.fresh.reviewMore")} title={t("home.fresh.reviewMore")}>
                  <Ellipsis aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="max-h-96 overflow-y-auto">
                {now.map(({ problem }) => (
                  <DropdownMenuGroup key={problem.id}>
                    <DropdownMenuLabel>{problem.title}</DropdownMenuLabel>
                    <DropdownMenuItem asChild>
                      <Link to="/problems/$problemId" params={{ problemId: problem.id }} search={{ review: true }} aria-label={`${t("practice.review.start")}: ${problem.title}`}>
                        <Play aria-hidden />
                        {t("practice.review.start")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => actions.snooze.mutate(problem.id)} aria-label={`${t("practice.review.snooze")}: ${problem.title}`}>
                      <Clock aria-hidden />
                      {t("practice.review.snooze")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => actions.remove.mutate(problem.id)} aria-label={`${t("practice.review.remove")}: ${problem.title}`}>
                      <Trash2 aria-hidden />
                      {t("practice.review.remove")}
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <Button asChild variant="secondary" className={SMALL}>
            <Link to="/library">{t("practice.hub.reviews.find")}</Link>
          </Button>
        )
      }
    >
      <p>{now.length > 0 ? t("practice.hub.reviews.due", { count: now.length }) : t("practice.hub.reviews.none")}</p>
      {soon > 0 ? <p>{t("practice.hub.reviews.soon", { count: soon })}</p> : now.length === 0 && <p>{t("practice.hub.reviews.how")}</p>}
    </Small>
  );
}

function Focus() {
  const { t } = useTranslation();
  const phase = useFocusPhase(), { start, stop } = useFocusActions();
  const [work] = useFocusWork(), [brk] = useFocusBreak();
  return (
    <Small
      title={t("practice.hub.focus.title")}
      testId="practice-focus"
      action={
        <>
          {phase ? (
            <Button variant="secondary" className={SMALL} onClick={() => stop.mutate()}>
              <Square aria-hidden />
              {t("practice.hub.focus.stop")}
            </Button>
          ) : (
            <Button variant="secondary" className={SMALL} onClick={() => start.mutate({ work, brk })} data-testid="focus-round">
              {t("practice.hub.focus.start")}
            </Button>
          )}
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={t("practice.hub.focus.rounds")} title={t("practice.hub.focus.rounds")}>
                <SlidersHorizontal aria-hidden />
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
              <DialogHeader>
                <DialogTitle>{t("focus.title")}</DialogTitle>
              </DialogHeader>
              <FocusCard />
            </DialogContent>
          </Dialog>
        </>
      }
    >
      {phase ? (
        <p data-testid="practice-focus-running">
          <span className="mr-2 font-mono text-[22px] leading-none font-bold text-foreground tabular-nums">{formatClock(phase.remaining)}</span>
          {t(`focus.phase.${phase.phase}`)}
        </p>
      ) : (
        <p>{t("practice.hub.focus.lead", { work: t("practice.hub.focus.minutes", { count: work }), rest: t("practice.hub.focus.minutes", { count: brk }) })}</p>
      )}
    </Small>
  );
}

const DAY_MS = 86_400_000;

function Plan() {
  const { t, i18n } = useTranslation();
  const today = useToday(), plan = usePlan();
  const p = plan.data;
  const left = p ? p.items.filter((i) => i.status === "pending") : [];
  const days = p ? Math.max(0, Math.round((Date.parse(p.end_day) - Date.parse(today)) / DAY_MS)) : 0;
  const count = (kind: string) => left.filter((i) => i.kind === kind).length;
  return (
    <Small
      title={t("plan.card")}
      testId="practice-plan"
      busy={plan.isPending}
      error={plan.error}
      action={
        <Button asChild variant="secondary" className={SMALL}>
          <Link to="/progress" search={{ tab: "plan" }}>
            {p ? t("practice.hub.plan.open") : t("plan.make")}
          </Link>
        </Button>
      }
    >
      {!p ? (
        <p>{t("practice.hub.plan.none")}</p>
      ) : left.length === 0 ? (
        <p>{t("practice.hub.plan.done")}</p>
      ) : (
        <p>
          {t("practice.hub.plan.until", { date: formatDay(p.end_day, i18n.language) })}{" "}
          {[t("practice.hub.plan.days", { count: days }), t("practice.hub.plan.topics", { count: count("topic") }), t("practice.hub.plan.problems", { count: count("problem") })].join(", ")}.
        </p>
      )}
    </Small>
  );
}

function ClassroomCard() {
  const { t } = useTranslation();
  const { lang } = usePrefs();
  const navigate = useNavigate();
  const assignments = useQuery({ queryKey: ["assignments", lang], queryFn: () => api.assignments(lang) });
  const all = assignments.data ?? [], running = all.find((a) => a.state === "running"), open = all.filter((a) => a.state === "not_started").length;
  const remaining = useRemaining(running?.ends_at ?? null);
  // What came of it, refused files included, shows on the classroom's page.
  const imp = useClassImport({ onDone: () => void navigate({ to: "/classroom" }) });
  return (
    <Small
      title={t("classroom.title")}
      testId="practice-classroom"
      busy={assignments.isPending}
      error={assignments.error ?? imp.error}
      action={
        <>
          {all.length === 0 && (
            <Button variant="secondary" className={SMALL} onClick={() => imp.mutate()} disabled={imp.isPending}>
              {t("practice.hub.classroom.import")}
            </Button>
          )}
          <Button asChild variant={all.length === 0 ? "ghost" : "secondary"} className={all.length === 0 ? "h-[42px]" : SMALL}>
            <Link to="/classroom" aria-label={`${t("practice.hub.open")}: ${t("classroom.title")}`}>
              {t("practice.hub.open")}
            </Link>
          </Button>
        </>
      }
    >
      {running ? (
        <p>
          <span className="font-semibold text-foreground">{running.meta.title}</span>. {remaining === null ? t("classroom.state.running") : t("classroom.remaining", { time: formatClock(remaining) })}
        </p>
      ) : all.length > 0 ? (
        <p>{open > 0 ? t("practice.hub.classroom.waiting", { count: open }) : t("practice.hub.classroom.finished")}</p>
      ) : (
        <p>{t("practice.hub.classroom.none")}</p>
      )}
    </Small>
  );
}
