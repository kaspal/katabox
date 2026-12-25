// Learn home (ADR 0029, mockup "LearnHome"): search, Continue, and every subject with its
// progress. Subjects with no topics yet say "Coming soon" and are not links.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BookCheck, Search } from "lucide-react";
import type { LearnPath, LearnSubject } from "@/bindings";
import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/ErrorNotice";
import { useLearnCatalog, useLearnPaths, useLearnSearch } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { useLastTopic, useLessons, useViewed, type Lessons } from "./engine/progress";
import { subjectIcon } from "./icons";
import { ReadingSection } from "./reading/ReadingSection";
import TopicThumb from "./thumb/TopicThumb";

/** Subject tints → stage families (decorative; the subject name is always shown). */
const TINT_FAMILY: Record<string, string> = {
  indigo: "blue",
  teal: "green",
  amber: "yellow",
  orange: "orange",
  violet: "violet",
  green: "green",
  pink: "red",
  yellow: "yellow",
  slate: "sand",
};

/** A stage icon tile in the subject's family. */
function FamilyTile({ tint, children }: { tint: string; children: React.ReactNode }) {
  const f = TINT_FAMILY[tint] ?? "sand";
  return (
    <span
      className="flex size-10 flex-none items-center justify-center rounded-[11px] border-[1.8px] border-ol"
      style={{ background: `var(--fam-${f}-top)`, color: "var(--on-fam)", boxShadow: `0 2px 0 var(--fam-${f}-side)` }}
      data-family={f}
    >
      {children}
    </span>
  );
}

/** Stage segment strip: one segment per topic, done in "ok", the next one in the accent. */
function SegmentStrip({ done, next }: { done: boolean[]; next: number }) {
  return (
    <span aria-hidden className="flex gap-[3px]" data-testid="segment-strip">
      {done.map((d, k) => (
        <i key={k} className={cn("block h-[7px] flex-1 rounded", d ? "bg-ok" : k === next ? "bg-primary" : "bg-border")} />
      ))}
    </span>
  );
}

/** "✓ 3 lessons done" on a subject or path card; nothing before the first one. */
function LessonsDone({ topics, lessons }: { topics: string[]; lessons: Lessons }) {
  const { t } = useTranslation();
  const count = topics.filter((id) => lessons[id]?.done).length;
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-1" data-testid="lessons-done">
      <BookCheck aria-hidden className="size-3.5 flex-none text-verdict-accepted" />
      {t("learn.home.lessons", { count })}
    </span>
  );
}

function SubjectCard({ s, viewed, lessons }: { s: LearnSubject; viewed: string[]; lessons: Lessons }) {
  const { t } = useTranslation();
  const { icon: Icon, tint } = subjectIcon(s.icon);
  const first = s.topics[0];
  const seen = s.topics.filter((tp) => viewed.includes(tp.id)).length;
  const body = (
    <>
      <div className="flex items-center gap-3">
        <FamilyTile tint={tint}>
          <Icon aria-hidden className="size-5" />
        </FamilyTile>
        <div>
          <h3 className="text-[15px] font-semibold">{s.name}</h3>
          <p className="text-xs text-muted-foreground">
            {first
              ? `${t("learn.home.topics", { count: s.topics.length })} · ${t("learn.home.viewed", { count: seen })}`
              : t("learn.home.coming_soon")}
          </p>
          <p className="text-xs text-muted-foreground">
            <LessonsDone topics={s.topics.map((tp) => tp.id)} lessons={lessons} />
          </p>
        </div>
      </div>
      <p className="text-[13px] leading-snug text-muted-foreground">{s.blurb}</p>
      {first && (
        <div
          role="progressbar"
          aria-label={t("learn.home.progress", { viewed: seen, total: s.topics.length })}
          aria-valuemin={0}
          aria-valuemax={s.topics.length}
          aria-valuenow={seen}
        >
          <SegmentStrip
            done={s.topics.map((tp) => viewed.includes(tp.id))}
            next={s.topics.findIndex((tp) => !viewed.includes(tp.id))}
          />
        </div>
      )}
    </>
  );
  const cls = "flex flex-col gap-2.5 rounded-xl border bg-card p-4";
  return first ? (
    <Link
      to="/learn/$subject/$topic"
      params={{ subject: s.id, topic: first.id }}
      className={cn(cls, "transition-colors hover:border-primary")}
      data-subject={s.id}
    >
      {body}
    </Link>
  ) : (
    <div className={cn(cls, "opacity-75")} data-subject={s.id} data-coming-soon>
      {body}
    </div>
  );
}

/** A learning path: its progress and a link to the first topic not viewed yet. */
function PathCard({ path, subjects, viewed, lessons }: { path: LearnPath; subjects: LearnSubject[]; viewed: string[]; lessons: Lessons }) {
  const { t } = useTranslation();
  const subjectOf = (id: string) => subjects.find((s) => s.topics.some((tp) => tp.id === id));
  const titleOf = (id: string) => subjectOf(id)?.topics.find((tp) => tp.id === id)?.title ?? id;
  const topics = path.topics.filter((id) => subjectOf(id));
  const seen = topics.filter((id) => viewed.includes(id)).length;
  const next = topics.find((id) => !viewed.includes(id)) ?? topics[0];
  const subject = next ? subjectOf(next) : undefined;
  return (
    <article className="flex flex-col gap-2.5 rounded-xl border bg-card p-4" data-path={path.id}>
      <h3 className="text-[15px] font-semibold">{path.title}</h3>
      <p className="text-[13px] leading-snug text-muted-foreground">{path.blurb}</p>
      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
        {t("learn.home.path_progress", { viewed: seen, total: topics.length })}
        <LessonsDone topics={topics} lessons={lessons} />
      </p>
      <div
        role="progressbar"
        aria-label={t("learn.home.progress", { viewed: seen, total: topics.length })}
        aria-valuemin={0}
        aria-valuemax={topics.length}
        aria-valuenow={seen}
      >
        <SegmentStrip done={topics.map((id) => viewed.includes(id))} next={next ? topics.indexOf(next) : -1} />
      </div>
      {next && subject && (
        <Button asChild variant={seen === 0 ? "default" : "outline"} size="sm" className="h-auto max-w-full self-start whitespace-normal py-1.5 text-left">
          <Link to="/learn/$subject/$topic" params={{ subject: subject.id, topic: next }}>
            {seen === topics.length
              ? t("learn.home.path_again", { topic: titleOf(next) })
              : seen === 0
                ? t("learn.home.path_start", { topic: titleOf(next) })
                : t("learn.home.path_next", { topic: titleOf(next) })}
          </Link>
        </Button>
      )}
    </article>
  );
}

export function LearnHome() {
  const { t } = useTranslation();
  const catalog = useLearnCatalog();
  const paths = useLearnPaths();
  const { viewed } = useViewed();
  const { lessons } = useLessons();
  const [last] = useLastTopic();
  const [playing, setPlaying] = useState(false);
  const [q, setQ] = useState("");
  const search = useLearnSearch(q);
  const subjects = catalog.data ?? [];
  const lastSubject = last ? subjects.find((s) => s.id === last.subject) : undefined;
  const lastTopic = lastSubject?.topics.find((tp) => tp.id === last?.topic);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 p-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="mb-1.5 text-3xl font-bold tracking-tight">{t("learn.home.heading")}</h1>
          <p className="text-muted-foreground">{t("learn.home.intro")}</p>
        </div>
        <label className="flex h-10 w-80 max-w-full items-center gap-2 rounded-lg border bg-card px-3 text-muted-foreground">
          <Search aria-hidden className="size-4 flex-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={t("learn.home.search_label")}
            placeholder={t("learn.home.search_placeholder")}
            className="w-full bg-transparent text-sm text-foreground outline-none"
          />
        </label>
      </div>

      {q.trim() !== "" && (
        <section aria-label={t("learn.home.results")} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t("learn.home.results")}</h2>
          {search.data?.length === 0 && (
            <p className="text-muted-foreground">{t("learn.home.no_results", { q: q.trim() })}</p>
          )}
          <ul className="flex flex-col gap-1.5" data-testid="learn-results">
            {search.data?.map((tp) => (
              <li key={tp.id}>
                <Link
                  to="/learn/$subject/$topic"
                  params={{ subject: tp.subject, topic: tp.id }}
                  className="flex items-center justify-between rounded-lg border bg-card px-3 py-2.5 hover:bg-accent"
                >
                  <span className="font-medium">{tp.title}</span>
                  <span className="text-sm text-muted-foreground">
                    {subjects.find((s) => s.id === tp.subject)?.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {last && lastSubject && lastTopic && (
        <section
          aria-label={t("learn.home.continue")}
          className="flex flex-wrap items-center gap-5 rounded-2xl border bg-card p-5"
          data-testid="learn-continue"
        >
          {/* The topic's real scene frozen on your step; it plays while hovered (Stage K4). */}
          <div
            className="w-[220px] flex-none overflow-hidden rounded-xl border-[1.5px] border-border"
            onPointerEnter={() => setPlaying(true)}
            onPointerLeave={() => setPlaying(false)}
          >
            <TopicThumb topic={last.topic} frame={last.step} input={last.input} playing={playing} height={110} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("learn.home.continue")}
            </div>
            <div className="my-1 text-xl font-bold">{lastTopic.title}</div>
            <div className="mb-3 text-sm text-muted-foreground">
              {t("learn.home.continue_detail", {
                subject: lastSubject.name,
                step: last.step + 1,
                total: Math.max(last.total, last.step + 1),
              })}
            </div>
            <Button asChild>
              <Link to="/learn/$subject/$topic" params={{ subject: last.subject, topic: last.topic }}>
                {t("learn.home.resume")}
              </Link>
            </Button>
          </div>
        </section>
      )}

      {(paths.data?.length ?? 0) > 0 && subjects.length > 0 && (
        <section aria-labelledby="learn-paths">
          <h2 id="learn-paths" className="mb-3.5 text-lg font-semibold">
            {t("learn.home.paths")}
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5" data-testid="paths">
            {paths.data!.map((p) => (
              <PathCard key={p.id} path={p} subjects={subjects} viewed={viewed} lessons={lessons} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="learn-subjects">
        <h2 id="learn-subjects" className="mb-3.5 text-lg font-semibold">
          {t("learn.home.subjects")}
        </h2>
        {catalog.isError && <ErrorNotice error={catalog.error} onRetry={() => void catalog.refetch()} />}
        {catalog.isPending && <p className="text-muted-foreground">{t("learn.home.loading")}</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5" data-testid="subjects">
          {subjects.map((s) => (
            <SubjectCard key={s.id} s={s} viewed={viewed} lessons={lessons} />
          ))}
        </div>
      </section>

      <ReadingSection />
    </div>
  );
}
