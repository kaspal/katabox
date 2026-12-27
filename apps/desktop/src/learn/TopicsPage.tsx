// All topics (ADR 0052; mockup N2): subjects, learning paths and the reading sets on the
// left, the topics of the chosen one in the middle, and the chosen topic's preview. The
// choice, the filter, the search and the topic are in the address, so Back returns to them.
import { useMemo } from "react";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, BookOpenText, Gauge, Play, Search } from "lucide-react";
import type { LearnTopicSummary } from "@/bindings";
import { Card, Chip, EmptyState, ProgressStrip, rowClass } from "@/components/parts";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { useLearnCatalog, useLearnPaths, useLearnSearch } from "@/lib/queries";
import { solvedIn, useReadingAnswers, useReadingSets } from "@/lib/reading";
import { cn } from "@/lib/utils";
import { useLastTopic, useLessons } from "./engine/progress";
import { LessonDone } from "./lesson/LessonDone";
import { goOnOf, TopicLink, TopicMark, useFacts, useGoOnLabel } from "./parts";
import { isWatched, shownState, useTopicStates, watchedOf } from "./states";
import { TopicPreview } from "./TopicPreview";
import { TOPIC_FILTERS, type TopicsSearch } from "./topicsSearch";
import { useListKeys } from "./useListKeys";

const route = getRouteApi("/learn/topics");

function Group({ on, name, count, total, bar = true, onClick, soon }: { on: boolean; name: string; count: number; total: number; bar?: boolean; onClick: () => void; soon?: string }) {
  if (soon)
    return (
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 px-3 text-sm text-muted-foreground">
        <span className="min-w-0 flex-1 font-semibold">{name}</span>
        <span className="text-[13px]">{soon}</span>
      </div>
    );
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex min-h-11 w-full flex-none items-center gap-2 rounded-[13px] px-3 py-1 text-left text-sm font-semibold transition-colors low:min-h-9", on ? "bg-accent-soft text-selected-foreground" : "hover:bg-accent")}>
      <span className="min-w-0 flex-1 leading-tight">{name}</span>
      {bar && <ProgressStrip value={count} total={total} className="h-1.5 w-6 flex-none narrow:hidden" />}
      <span className="min-w-9 flex-none text-right font-mono text-[13px] font-normal text-muted-foreground">
        {count}/{total}
      </span>
    </button>
  );
}

export function TopicsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = useNavigate();
  const catalog = useLearnCatalog(), paths = useLearnPaths(), sets = useReadingSets(), answers = useReadingAnswers();
  const { states, error, refetch } = useTopicStates();
  const { lessons } = useLessons();
  const [last] = useLastTopic();
  const found = useLearnSearch(search.q ?? "");
  const facts = useFacts(), goLabel = useGoOnLabel();
  const subjects = useMemo(() => catalog.data ?? [], [catalog.data]);
  const byId = useMemo(() => new Map(subjects.flatMap((s) => s.topics).map((x) => [x.id, x])), [subjects]);
  // Every change replaces the address: Back leaves this page.
  const go = (to: TopicsSearch) => void navigate({ to: "/learn/topics", search: to, replace: true });
  const pick = (to: TopicsSearch) => go({ show: search.show, ...to });

  const path = search.path ? paths.data?.find((p) => p.id === search.path) : undefined;
  const reading = search.read && !search.q;
  const own = subjects.find((s) => s.id === search.subject && s.topics.length > 0);
  // A link to a topic opens on its subject.
  const subject = own ?? subjects.find((s) => s.topics.some((x) => x.id === (search.topic ?? last?.topic))) ?? subjects.find((s) => s.topics.length > 0);
  const group: { title: string; about: string; topics: LearnTopicSummary[] } = search.q
    ? { title: t("learn.topics.found", { q: search.q }), about: t("learn.home.topics", { count: found.data?.length ?? 0 }), topics: found.data ?? [] }
    : path
      ? { title: path.title, about: path.blurb, topics: path.topics.flatMap((id) => byId.get(id) ?? []) }
      : { title: subject?.name ?? "", about: subject?.blurb ?? "", topics: subject?.topics ?? [] };
  const show = search.show ?? "all";
  const list = group.topics.filter((x) => {
    if (show === "new") return !isWatched(states, x.id);
    if (show === "rusty") return states.get(x.id)?.state === "rusty";
    return show === "problems" ? x.problems.length > 0 : true;
  });
  const goOn = (id: string) => goOnOf(id, last, lessons, states);
  // The chosen topic: the address, else the one left half way, else the first not watched.
  const chosen =
    list.find((x) => x.id === search.topic) ?? (search.q ? undefined : (list.find((x) => goOn(x.id).kind === "step") ?? list.find((x) => !isWatched(states, x.id)))) ?? list[0];
  const at = chosen ? list.indexOf(chosen) : -1;
  const select = (x: LearnTopicSummary | undefined) => x && x.id !== search.topic && go({ ...search, topic: x.id });
  const openTopic = () => {
    if (!chosen) return;
    // The place goes into the address first, so Back finds it.
    if (search.topic !== chosen.id) go({ ...search, topic: chosen.id });
    void navigate({ to: "/learn/$subject/$topic", params: { subject: chosen.subject, topic: chosen.id }, search: { tab: goOn(chosen.id).tab } });
  };
  const keys = useListKeys<HTMLDivElement>(list.length, at, (to) => select(list[to]), openTopic);
  const lessonsDone = group.topics.filter((x) => lessons[x.id]?.done).length;
  const failed = catalog.error ?? paths.error ?? error;

  return (
    <section className="mx-auto flex h-full min-h-0 w-full max-w-[1840px] flex-col gap-4 px-8 pt-[22px] pb-[26px] narrow:gap-3 narrow:px-5 low:gap-3 low:pt-3 low:pb-3">
      <header className="flex flex-none flex-wrap items-center gap-3">
        <Button asChild variant="secondary" size="icon" className="size-[46px]">
          <Link to="/learn" aria-label={t("learn.topic.back")} title={t("learn.topic.back")}>
            <ArrowLeft aria-hidden className="size-5" />
          </Link>
        </Button>
        <h1 className="mr-6 text-[30px] leading-[1.15] font-[750] tracking-[-0.02em]">{t("learn.topics.title")}</h1>
        <label className="flex h-[46px] w-[360px] max-w-full items-center gap-2.5 rounded-lg border border-card-line bg-card px-4 text-muted-foreground focus-within:ring-2 focus-within:ring-ring narrow:w-60">
          <Search aria-hidden className="size-[18px] flex-none" />
          <input
            type="search"
            value={search.q ?? ""}
            onChange={(e) => go({ subject: search.subject, path: search.path, show: search.show, q: e.target.value || undefined })}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "Enter") return;
              e.preventDefault();
              keys.ref.current?.querySelector<HTMLElement>('[data-row][tabindex="0"]')?.focus();
            }}
            aria-label={t("learn.home.search_label")}
            placeholder={t("learn.topics.placeholder")}
            className="h-full min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        <div role="group" aria-label={t("learn.topics.show")} className="ml-auto flex flex-wrap gap-1.5">
          {TOPIC_FILTERS.map((f) => (
            <Chip key={f} on={show === f} disabled={reading} onClick={() => go({ ...search, topic: undefined, show: f === "all" ? undefined : f })}>
              {t(`learn.topics.filter.${f}`)}
            </Chip>
          ))}
        </div>
      </header>
      {failed && (
        <ErrorNotice
          error={failed}
          onRetry={() => {
            void catalog.refetch();
            void paths.refetch();
            void refetch();
          }}
        />
      )}

      <div className={cn("grid min-h-0 flex-1 gap-[18px] narrow:gap-3", reading ? "grid-cols-[302px_minmax(0,1fr)] max-[1399px]:grid-cols-[250px_minmax(0,1fr)] narrow:grid-cols-[212px_minmax(0,1fr)]" : "grid-cols-[302px_minmax(0,1fr)_440px] max-[1399px]:grid-cols-[250px_minmax(0,1fr)_360px] narrow:grid-cols-[212px_minmax(0,1fr)_300px]")}>
        <Card as="nav" aria-label={t("learn.topics.groups")} className="flex min-h-0 flex-col gap-px overflow-auto p-3.5 narrow:p-2">
          <p className="mx-3 mt-0.5 mb-1.5 text-[13px] font-semibold text-muted-foreground">{t("learn.topics.subjects")}</p>
          {subjects.map((s) => (
            <Group key={s.id} on={!search.q && !path && !reading && s === subject} name={s.name} count={watchedOf(states, s.topics.map((x) => x.id))} total={s.topics.length} onClick={() => pick({ subject: s.id })} soon={s.topics.length === 0 ? t("learn.picker.coming_soon") : undefined} />
          ))}
          {paths.data && paths.data.length > 0 && <p className="mx-3 mt-3.5 mb-1.5 text-[13px] font-semibold text-muted-foreground">{t("learn.home.paths")}</p>}
          {paths.data?.map((p) => (
            <Group key={p.id} on={!search.q && p === path} name={p.title} count={watchedOf(states, p.topics)} total={p.topics.length} bar={false} onClick={() => pick({ path: p.id })} />
          ))}
          {sets.data && sets.data.length > 0 && (
            <>
              <p className="mx-3 mt-3.5 mb-1.5 text-[13px] font-semibold text-muted-foreground">{t("reading.heading")}</p>
              <Group on={!!reading} name={t("learn.topics.read")} count={sets.data.reduce((n, s) => n + solvedIn(s.id, answers.data), 0)} total={sets.data.reduce((n, s) => n + s.items, 0)} bar={false} onClick={() => go({ read: true })} />
            </>
          )}
        </Card>

        {reading ? (
          <ReadingSets />
        ) : (
          <section aria-label={group.title} className="flex min-h-0 flex-col gap-3">
            <div className="flex-none px-1 pt-1">
              <h2 className="text-[23px] leading-tight font-[750] tracking-[-0.015em]">{group.title}</h2>
              <p className="mt-1 text-[15px] text-muted-foreground">
                {group.about}
                {lessonsDone > 0 && <span className="whitespace-nowrap" data-testid="lessons-done"> ({t("learn.home.lessons", { count: lessonsDone })})</span>}
              </p>
            </div>
            {list.length === 0 && catalog.data && !(search.q && found.isPending) ? (
              <EmptyState
                title={search.q && group.topics.length === 0 ? t("learn.home.no_results", { q: search.q }) : t(`learn.topics.empty.${show === "all" ? "problems" : show}`)}
                action={
                  <Button variant="secondary" onClick={() => go({ subject: search.subject, path: search.path })}>
                    {t("learn.topics.show_all")}
                  </Button>
                }
              />
            ) : (
              <div ref={keys.ref} onKeyDown={keys.onKeyDown} role="listbox" aria-label={group.title} className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(min(100%,225px),1fr))] content-start gap-[9px] overflow-auto p-0.5" data-testid="topics">
                {list.map((x, k) => {
                  const s = states.get(x.id), g = goOn(x.id), on = x === chosen;
                  const state = shownState(s, !!path && k === list.findIndex((y) => !isWatched(states, y.id)));
                  return (
                    <div key={x.id} role="option" aria-selected={on} tabIndex={on ? 0 : -1} data-row data-topic={x.id} onClick={() => select(x)} onDoubleClick={openTopic} className={cn("flex min-h-[74px] cursor-pointer items-center gap-3.5 rounded-xl border border-card-line px-3.5 py-2.5 low:min-h-[60px]", on ? "bg-card ring-2 ring-primary ring-inset" : "bg-card hover:bg-accent")}>
                      <TopicMark state={state} here={g.kind === "step" ? "started" : undefined} n={k + 1} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] leading-snug font-semibold">{x.title}</span>
                        <span className="block text-[13.5px] text-muted-foreground">{g.kind === "step" ? t("learn.lesson.step", { step: g.step, total: g.total }) : facts({ minutes: s?.minutes }) + (x.problems.length ? `, ${t("learn.topics.problems", { count: x.problems.length })}` : "")}</span>
                      </span>
                      {lessons[x.id]?.done && <LessonDone />}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {!reading && (
          <Card as="aside" aria-label={t("learn.topics.preview")} className="min-h-0 overflow-hidden">
            {chosen && (
              <TopicPreview topic={chosen} states={states} go={goOn(chosen.id)} high="h-[330px] max-[1399px]:h-[230px] low:h-[170px]" className="h-full">
                <Button size="lg" className="h-[54px] w-full text-base low:h-11" onClick={openTopic} data-testid="open-topic">
                  <Play aria-hidden className="size-[18px]" />
                  {goLabel(goOn(chosen.id))}
                </Button>
                <div className="grid grid-cols-3 gap-2">
                  {(["theory", "code", "practice"] as const).map((tab) => (
                    <Button key={tab} asChild variant="secondary" className="h-[46px] px-2 low:h-9">
                      <TopicLink topic={chosen} tab={tab} onClick={() => select(chosen)}>
                        {tab === "practice" ? t("learn.topics.quiz") : t(`learn.tabs.${tab}`)}
                      </TopicLink>
                    </Button>
                  ))}
                </div>
              </TopicPreview>
            )}
          </Card>
        )}
      </div>
    </section>
  );
}

/** The reading sets with their progress. */
function ReadingSets() {
  const { t } = useTranslation();
  const sets = useReadingSets(), answers = useReadingAnswers();
  return (
    <section aria-label={t("reading.heading")} className="flex min-h-0 flex-col gap-3">
      <div className="flex-none px-1 pt-1">
        <h2 className="text-[23px] leading-tight font-[750] tracking-[-0.015em]">{t("reading.heading")}</h2>
        <p className="mt-1 max-w-prose text-[15px] text-muted-foreground">{t("reading.intro")}</p>
      </div>
      <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(300px,1fr))] content-start gap-[9px] overflow-auto p-0.5" data-testid="reading-sets">
        {sets.data?.map((s) => {
          const solved = solvedIn(s.id, answers.data), Icon = s.kind === "print" ? BookOpenText : Gauge;
          const progress = t("reading.progress", { solved, total: s.items });
          return (
            <Link key={s.id} to="/learn/reading/$set" params={{ set: s.id }} search={{}} data-set={s.id} className={rowClass(false, "flex-col items-stretch gap-2 bg-card p-5 hover:bg-accent")}>
              <span className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
                <Icon aria-hidden className="size-4" />
                {t(`exercise.kind.${s.kind}`)}
              </span>
              <h3 className="text-[17px] font-bold">{s.title}</h3>
              <p className="text-muted-foreground">{s.blurb}</p>
              <p className="mt-auto text-[13px] text-muted-foreground">{progress}</p>
              <ProgressStrip value={solved} total={s.items} label={progress} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
