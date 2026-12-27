// The start of Learn (ADR 0029, 0052; mockup N1): the large picture with the next topic, the
// chosen path beside it, and every subject with its progress. Choosing a step of the path
// changes the picture and stays here. Subjects with no topics yet say "Coming soon".
import { lazy, Suspense, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookOpenText, List, Play, Search } from "lucide-react";
import type { LearnSubject, LearnTopicSummary } from "@/bindings";
import { Card, Page, Segmented, Whole } from "@/components/parts";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLearnCatalog, useLearnSearch, useLearnTopic } from "@/lib/queries";
import { solvedIn, useReadingAnswers, useReadingSets } from "@/lib/reading";
import { cn } from "@/lib/utils";
import { useHomePath, type PathProgress } from "@/practice/home/path";
import { blurbOf } from "./blurb";
import { useLastTopic, useLessons } from "./engine/progress";
import { goOnOf, StateLegend, StateStrip, TopicLink, useFacts, useGoOnLabel, type GoOn } from "./parts";
import { isWatched, useTopicStates, watchedOf, type States } from "./states";
import Showcase from "./thumb/Showcase";

/** The pictures come after the page itself, so the index opens as fast without them. */
const SubjectArt = lazy(() => import("./thumb/SubjectArt").then((m) => ({ default: m.SubjectArt })));

/** How many steps of the path are listed. */
const PATH_ROWS = 5;

function SearchBox({ subjects }: { subjects: LearnSubject[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const search = useLearnSearch(q);
  return (
    <div
      className="relative w-[380px] max-w-full"
      onKeyDown={(e) => {
        if (e.key === "Escape" && q) setQ("");
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) void navigate({ to: "/learn/topics", search: { q: q.trim() } });
        }}
        className="flex h-[46px] items-center gap-2.5 rounded-lg border border-card-line bg-card px-4 text-muted-foreground focus-within:ring-2 focus-within:ring-ring"
      >
        <Search aria-hidden className="size-[18px] flex-none" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("learn.home.search_label")} placeholder={t("learn.home.search_placeholder")} className="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground" />
      </form>
      {q.trim() !== "" && (
        <Card aria-label={t("learn.home.results")} className="absolute inset-x-0 top-[54px] z-30 max-h-[min(420px,70vh)] overflow-auto rounded-xl border-border bg-popover p-2 shadow-lg">
          {search.data?.length === 0 && <p className="p-3 text-muted-foreground">{t("learn.home.no_results", { q: q.trim() })}</p>}
          <ul className="flex flex-col gap-0.5" data-testid="learn-results">
            {search.data?.map((tp) => (
              <li key={tp.id}>
                <TopicLink topic={tp} className="flex min-h-10 items-center justify-between gap-3 rounded-lg px-3 py-1.5 hover:bg-accent">
                  <span className="font-semibold">{tp.title}</span>
                  <span className="text-right text-sm text-muted-foreground">{subjects.find((s) => s.id === tp.subject)?.name}</span>
                </TopicLink>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

/** The large picture and what it shows. */
function Hero({ topic, subject, kind, go, input, hold, states }: { topic: LearnTopicSummary; subject: LearnSubject; kind: string; go: GoOn; input?: number[]; hold: boolean; states: States }) {
  const { t } = useTranslation();
  const label = useGoOnLabel(), facts = useFacts();
  const view = useLearnTopic(topic.id);
  const full = view.data?.topic;
  return (
    <Card aria-label={topic.title} className="relative min-h-[380px] flex-1 overflow-hidden rounded-[30px]" data-testid="learn-continue" data-topic={topic.id}>
      <Showcase topic={topic.id} input={input} frame={go.tab === "code" ? go.step - 1 : undefined} hold={hold} className="absolute inset-0">
        <div data-side className="absolute inset-y-0 left-0 flex w-[min(462px,46%)] flex-col items-start justify-end pb-[34px] pl-[38px] low:pb-6 low:pl-6">
          <p className="mb-2 text-[15.5px] font-semibold text-link">{kind}</p>
          <h2 className="text-[clamp(26px,2.6vw,41px)] leading-[1.06] font-[780] tracking-[-0.028em]"><Whole text={topic.title} /></h2>
          <p className="mt-3 line-clamp-6 max-[1439px]:line-clamp-4 text-[16.5px] leading-normal text-muted-foreground narrow:text-[15px] low:line-clamp-3">{full ? blurbOf(full.theory) : "\u00a0"}</p>
          <p className="mt-3 mb-5 font-mono text-sm">{facts({ cost: full?.complexity.average, problems: topic.problems.length, minutes: states.get(topic.id)?.minutes }) || "\u00a0"}</p>
          <div className="flex flex-wrap gap-2.5">
            <Button asChild size="lg" className="h-[54px] px-7 text-base narrow:h-11 narrow:px-4">
              <TopicLink topic={topic} tab={go.tab}>
                <Play aria-hidden className="size-[18px]" />
                {label(go)}
              </TopicLink>
            </Button>
            <Button asChild variant="secondary" size="lg" className="h-[54px] narrow:h-11 narrow:px-4">
              <Link to="/learn/topics" search={{ subject: subject.id }}>
                {t("learn.home.more", { subject: subject.name })}
              </Link>
            </Button>
          </div>
        </div>
      </Showcase>
    </Card>
  );
}

type Chosen = { topic: string; subject: string };

function PathBox({ progress, paths, onPath, states, subjectOf, chosen, onChoose, goOn }: { progress: PathProgress; paths: { id: string; title: string }[]; onPath: (id: string) => void; states: States; subjectOf: (id: string) => LearnSubject | undefined; chosen: string | undefined; onChoose: (c: Chosen) => void; goOn: (topic: string) => GoOn }) {
  const { t } = useTranslation();
  const topics = progress.steps.map((s) => s.topic);
  const ids = topics.map((x) => x.id);
  const done = watchedOf(states, ids);
  const first = ids.findIndex((id) => !isWatched(states, id));
  const from = first === -1 ? 0 : Math.max(0, Math.min(first, ids.length - PATH_ROWS));
  return (
    <Card as="aside" aria-label={t("learn.home.path")} className="flex w-[424px] flex-none flex-col gap-3 p-[18px] pb-4 max-xl:w-[360px] narrow:w-full" data-testid="paths" data-path={progress.path.id}>
      <Segmented label={t("learn.home.paths")} value={progress.path.id} options={paths.map((p) => ({ value: p.id, label: p.title }))} onChange={onPath} className="w-full [&>button]:h-[42px] [&>button]:px-1.5 [&>button]:text-[13.5px] [&>button]:leading-tight [&>button]:whitespace-normal" />
      <div className="px-1.5">
        <StateStrip topics={ids} states={states} next={ids[first]} label={t("learn.home.progress", { viewed: done, total: ids.length })} />
        <p className="mt-2 text-[13.5px] text-muted-foreground">
          {t("learn.home.path_progress", { viewed: done, total: ids.length })}. {first === -1 ? t("learn.home.path_finished") : progress.path.blurb}{" "}
          <Link to="/learn/topics" search={{ path: progress.path.id }} className="font-semibold whitespace-nowrap text-link hover:underline">
            {t("learn.home.all_steps", { count: ids.length })}
          </Link>
        </p>
      </div>
      <ol aria-label={t("learn.home.path_next")} className="flex flex-col gap-0.5">
        {topics.slice(from, from + PATH_ROWS).map((tp, k) => {
          const on = tp.id === chosen, go = goOn(tp.id), step = progress.steps[from + k]!;
          const problem = step.nextUnsolved?.title;
          const subject = subjectOf(tp.id)?.name ?? "";
          return (
            <li key={tp.id}>
              <button type="button" aria-pressed={on} onClick={() => onChoose({ topic: tp.id, subject: tp.subject })} className={cn("flex min-h-[54px] w-full items-center gap-3 rounded-xl px-2 py-1 text-left transition-colors", on ? "bg-accent-soft" : "hover:bg-accent")} data-step-topic={tp.id}>
                <span className={cn("flex size-10 flex-none items-center justify-center rounded-lg text-sm font-bold", on ? "bg-primary text-primary-foreground" : "bg-chip")}>{from + k + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-snug font-semibold">{tp.title}</span>
                  <span className="block text-[13.5px] text-muted-foreground">{go.kind === "step" ? t("learn.home.stopped", { step: go.step, total: go.total }) : problem ? t("learn.home.then", { subject, problem }) : subject}</span>
                </span>
                {states.get(tp.id)?.minutes && <span className="flex-none font-mono text-[13px] text-muted-foreground">{t("learn.facts.minutes", { count: states.get(tp.id)!.minutes! })}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function SubjectCard({ s, states, playing, onHover }: { s: LearnSubject; states: States; playing: boolean; onHover: (on: boolean) => void }) {
  const { t } = useTranslation();
  const ids = s.topics.map((x) => x.id), seen = watchedOf(states, ids);
  const body = (
    <>
      <span className="block min-h-[88px] flex-1">
        <Suspense>
          <SubjectArt subject={s.id} playing={playing} className="size-full" />
        </Suspense>
      </span>
      <span className="flex items-baseline gap-2 px-3.5 pb-2">
        <span className="min-w-0 flex-1 text-[15px] leading-snug font-semibold">{s.name}</span>
        <span className="flex-none font-mono text-[13px] text-muted-foreground">{ids.length > 0 ? `${seen}/${ids.length}` : ""}</span>
      </span>
      <span className="block px-3.5 pb-3.5">
        {ids.length > 0 ? <StateStrip topics={ids} states={states} label={t("learn.home.progress", { viewed: seen, total: ids.length })} /> : <span className="block text-[13px] text-muted-foreground">{t("learn.home.coming_soon")}</span>}
      </span>
    </>
  );
  const cls = "flex h-full min-h-[160px] flex-col overflow-hidden rounded-card border border-card-line bg-card shadow-card";
  if (ids.length === 0)
    return (
      <div className={cn(cls, "opacity-75")} data-subject={s.id} data-coming-soon>
        {body}
      </div>
    );
  return (
    <Link to="/learn/topics" search={{ subject: s.id }} className={cn(cls, "transition-colors hover:bg-accent")} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)} data-subject={s.id}>
      {body}
    </Link>
  );
}

/** One line for the reading exercises; the sets themselves are a group of All topics. */
function ReadLine() {
  const { t } = useTranslation();
  const sets = useReadingSets(), answers = useReadingAnswers();
  if (!sets.data?.length) return null;
  const total = sets.data.reduce((n, s) => n + s.items, 0), solved = sets.data.reduce((n, s) => n + solvedIn(s.id, answers.data), 0);
  return (
    <span className="flex items-center gap-3 text-sm text-muted-foreground" data-testid="read-line">
      {t("learn.home.read_line", { solved, total })}
      <Button asChild variant="secondary" size="sm">
        <Link to="/learn/topics" search={{ read: true }}>
          <BookOpenText aria-hidden className="size-4" />
          {t("reading.heading")}
        </Link>
      </Button>
    </span>
  );
}

export function LearnHome() {
  const { t } = useTranslation();
  const catalog = useLearnCatalog();
  const path = useHomePath();
  const { states, error } = useTopicStates();
  const { lessons } = useLessons();
  const [last] = useLastTopic();
  const [picked, setPicked] = useState<Chosen | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const subjects = catalog.data ?? [];
  const all = subjects.flatMap((s) => s.topics);
  const byId = new Map(all.map((x) => [x.id, x]));
  const subjectOf = (id: string) => subjects.find((s) => s.topics.some((x) => x.id === id));
  const goOn = (id: string) => goOnOf(id, last, lessons, states);
  const progress = path.progress ?? undefined;
  const ready = catalog.data && states.size > 0 && progress;

  // What the picture shows: the choice, else a topic left half way, else the path's next one.
  const nextOf = (p: PathProgress) => (p.steps.find((s) => !isWatched(states, s.topic.id)) ?? p.steps[0])?.topic;
  const open = last && byId.has(last.topic) && goOn(last.topic).kind !== "again" ? byId.get(last.topic) : undefined;
  const shown = (picked ? byId.get(picked.topic) : undefined) ?? open ?? (progress && nextOf(progress));
  const place = shown && progress ? progress.steps.findIndex((s) => s.topic.id === shown.id) : -1;
  const subject = shown && subjectOf(shown.id);
  const failed = catalog.error ?? path.error ?? error;

  return (
    <Page
      className="gap-4 pb-5"
      title={t("learn.title")}
      actions={
        <>
          <SearchBox subjects={subjects} />
          <Button asChild variant="secondary" size="lg" className="h-[46px]">
            <Link to="/learn/topics" search={{}}>
              <List aria-hidden className="size-[18px]" />
              {t("learn.home.all", { count: all.length })}
            </Link>
          </Button>
        </>
      }
    >
      {failed && (
        <ErrorNotice
          error={failed}
          onRetry={() => {
            void catalog.refetch();
            path.refetch();
          }}
        />
      )}
      {ready && shown && subject ? (
        <div className="flex min-h-[478px] flex-none gap-[18px] narrow:min-h-0 narrow:flex-col min-[2200px]:min-h-[640px]">
          <Hero
            topic={shown}
            subject={subject}
            go={goOn(shown.id)}
            input={last?.topic === shown.id ? last.input : undefined}
            hold={hover !== null}
            states={states}
            kind={place >= 0 ? t("learn.home.path_step", { path: progress.path.title, step: place + 1, total: progress.steps.length }) : t("learn.home.continue_in", { subject: subject.name })}
          />
          <PathBox
            progress={progress}
            paths={path.paths}
            onPath={(id) => {
              path.setHomePath(id);
              const to = path.paths.find((p) => p.id === id);
              const first = to?.topics.find((x) => byId.has(x) && !isWatched(states, x)) ?? to?.topics.find((x) => byId.has(x));
              if (first) setPicked({ topic: first, subject: byId.get(first)!.subject });
            }}
            states={states}
            subjectOf={subjectOf}
            chosen={shown.id}
            onChoose={setPicked}
            goOn={goOn}
          />
        </div>
      ) : (
        !failed && <Skeleton className="h-[482px] flex-none rounded-[30px]" />
      )}

      <section aria-labelledby="learn-subjects" className="flex flex-1 flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id="learn-subjects" className="text-[19px] font-bold">
            {t("learn.home.subjects")}
          </h2>
          <p className="text-muted-foreground">{t("learn.home.watched", { count: watchedOf(states, all.map((x) => x.id)), total: all.length })}</p>
          <ReadLine />
          <StateLegend className="ml-auto" />
        </div>
        {catalog.isPending && <p className="text-muted-foreground">{t("learn.home.loading")}</p>}
        <div className="grid flex-1 auto-rows-fr grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3" data-testid="subjects">
          {subjects.map((s) => (
            <SubjectCard key={s.id} s={s} states={states} playing={hover === s.id} onHover={(on) => setHover(on ? s.id : null)} />
          ))}
        </div>
      </section>
    </Page>
  );
}
