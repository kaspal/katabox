// Home → your path (ADR 0041, 0052): every step with its topic's picture, in one row that
// scrolls sideways and opens at the current step.
import { Suspense, lazy, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, CardTitle, Mark, PictureCard } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useLessons } from "@/learn/engine/progress";
import { useReducedMotion } from "@/learn/engine/media";
import { LessonDone } from "@/learn/lesson/LessonDone";
import type { PathProgress, PathStep, useHomePath } from "@/practice/home/path";

const TopicThumb = lazy(() => import("@/learn/thumb/TopicThumb"));

/** How many steps before the current one stay in view. */
const BEFORE = 3;

export function PathRow({ home, moving, onMove }: { home: ReturnType<typeof useHomePath>; /** The step whose picture moves. */ moving: string | null; onMove: (id: string | null) => void }) {
  const { t } = useTranslation();
  const g = home.progress;
  const row = useRef<HTMLOListElement>(null), still = useReducedMotion();
  const [ends, setEnds] = useState({ start: true, end: true });
  const read = () => {
    const el = row.current;
    if (el) setEnds({ start: el.scrollLeft < 2, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 2 });
  };
  const turn = (by: 1 | -1) => {
    const el = row.current!;
    el.scrollBy({ left: by * el.clientWidth * 0.8, behavior: still ? "auto" : "smooth" });
  };
  return (
    <Card aria-labelledby="home-path-title" className="flex-none px-6 pt-3 pb-4" data-testid="path-card">
      <div className="mb-2 flex min-h-8 flex-wrap items-center gap-x-3.5 gap-y-1">
        <CardTitle id="home-path-title">{g ? g.path.title : t("home.path.title")}</CardTitle>
        {g && (
          <span className="text-muted-foreground" data-testid="path-summary">
            {t("home.path.done", { done: g.done, total: g.steps.length })}
            {g.current >= g.steps.length && `, ${t("home.path.finished")}`}
          </span>
        )}
        <span className="ml-auto flex items-center gap-x-4">
          <Link to="/progress" search={{ tab: "overview" }} className="inline-flex min-h-8 items-center font-semibold text-link hover:underline">
            {t("home.path.map")}
          </Link>
          {home.paths.length > 1 && g && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="link" size="sm" className="gap-1 px-0 text-[14.5px] font-semibold text-link" data-testid="change-path">
                  {t("home.path.change")}
                  <ChevronDown aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup value={g.path.id} onValueChange={(id) => home.setHomePath(id)}>
                  {home.paths.map((p) => (
                    <DropdownMenuRadioItem key={p.id} value={p.id}>
                      {p.title}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {!(ends.start && ends.end) && (
            <span className="flex gap-1.5">
              <Button variant="secondary" size="icon" className="size-8" disabled={ends.start} aria-label={t("home.path.back")} title={t("home.path.back")} onClick={() => turn(-1)}>
                <ChevronLeft aria-hidden />
              </Button>
              <Button variant="secondary" size="icon" className="size-8" disabled={ends.end} aria-label={t("home.path.on")} title={t("home.path.on")} onClick={() => turn(1)}>
                <ChevronRight aria-hidden />
              </Button>
            </span>
          )}
        </span>
      </div>
      {home.isPending ? <Skeleton className="h-[168px] w-full" /> : home.error ? <ErrorNotice error={home.error} onRetry={home.refetch} /> : g && g.steps.length > 0 ? <Steps key={g.path.id} g={g} row={row} read={read} moving={moving} onMove={onMove} /> : null}
    </Card>
  );
}

function Steps({ g, row, read, moving, onMove }: { g: PathProgress; row: React.RefObject<HTMLOListElement | null>; read: () => void; moving: string | null; onMove: (id: string | null) => void }) {
  const { t } = useTranslation();
  const from = Math.max(0, g.current - BEFORE);
  useLayoutEffect(() => {
    const el = row.current!, first = el.children[from] as HTMLElement | undefined;
    if (first) el.scrollLeft = first.offsetLeft;
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
    // Only when the place on the path changes; scrolling by hand stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, g.steps.length]);
  return (
    <ol
      ref={row}
      onScroll={read}
      aria-label={t("home.path.aria", { path: g.path.title, done: g.done, total: g.steps.length })}
      className="relative grid auto-cols-[max(168px,calc((100%-72px)/7))] grid-flow-col gap-3 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]"
      data-testid="path-track"
    >
      {g.steps.map((s, i) => (
        <Step key={s.topic.id} step={s} index={i} moving={moving === s.topic.id} onMove={onMove} />
      ))}
    </ol>
  );
}

function Step({ step, index, moving, onMove }: { step: PathStep; index: number; moving: boolean; onMove: (id: string | null) => void }) {
  const { t } = useTranslation();
  const { topic, state } = step;
  const lesson = useLessons().lessons[topic.id]?.done ?? false;
  const label = state === "done" ? t("home.path.node.done", { topic: topic.title }) : state === "current" ? t("home.path.node.current", { topic: topic.title, solved: step.solved, total: step.total }) : t("home.path.node.todo", { topic: topic.title, n: index + 1 });
  const word = state === "done" ? "done" : state === "current" ? (step.viewed ? "solve" : "next") : step.viewed ? "watched" : "todo";
  return (
    <li className="snap-start" onPointerEnter={() => onMove(topic.id)} onPointerLeave={() => onMove(null)} onFocus={() => onMove(topic.id)} onBlur={() => onMove(null)}>
      <Link
        to="/learn/$subject/$topic"
        params={{ subject: topic.subject, topic: topic.id }}
        aria-label={lesson ? `${label}, ${t("learn.lesson.done")}` : label}
        aria-current={state === "current" ? "step" : undefined}
        className="group block h-full rounded-xl focus-visible:-outline-offset-2"
        data-testid={`path-node-${topic.id}`}
        data-state={state}
      >
        <PictureCard
          on={state === "current"}
          picture={
            <Suspense fallback={<span className="block h-[88px]" />}>
              <TopicThumb topic={topic.id} playing={moving} height={88} className="bg-transparent" />
            </Suspense>
          }
          title={topic.title}
          note={
            <span className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
              {t(`home.path.state.${word}`)}
              {lesson && <LessonDone />}
              {step.total > 0 && <span className="ml-auto font-mono tabular-nums">{t("home.path.solved", { solved: step.solved, total: step.total })}</span>}
            </span>
          }
          corner={
            state === "todo" ? undefined : (
              <Mark aria-hidden tone={state === "done" ? "ok" : "next"} className="size-6 rounded-lg [&_svg]:size-3.5">
                {state === "done" ? <Check strokeWidth={3} /> : <ArrowRight strokeWidth={3} />}
              </Mark>
            )
          }
        />
      </Link>
    </li>
  );
}
