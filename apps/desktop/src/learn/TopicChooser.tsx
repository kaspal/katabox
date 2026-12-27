// The topic's name on the lesson page opens this list (ADR 0052; mockup N4): subjects, the
// topics of one, and a preview with the topic's own scene. Arrow keys move, Enter opens, Esc
// and a click outside close it and the focus goes back to the name. Beside the name: the
// previous and the next topic of the subject.
import { useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronLeft, ChevronRight, Play } from "lucide-react";
import { Popover } from "radix-ui";
import type { LearnSubject, LearnTopicSummary } from "@/bindings";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FLOAT } from "./canvas/look";
import type { LastTopic, Lessons } from "./engine/progress";
import { LessonDone } from "./lesson/LessonDone";
import { goOnOf, TopicLink, TopicMark, useFacts } from "./parts";
import { shownState, watchedOf, type States } from "./states";
import { TopicPreview } from "./TopicPreview";
import { useListKeys } from "./useListKeys";

type Props = {
  subjects: LearnSubject[];
  current: { subject: string; topic: string; title: string; subjectName: string };
  states: States;
  lessons: Lessons;
  last: LastTopic | null;
  /** Keep the list open beside the lesson; nothing where there is no room for it. */
  onPin?: () => void;
};

export function TopicName(props: Props) {
  const { t } = useTranslation();
  const { subjects, current } = props;
  const [open, setOpen] = useState(false);
  const topics = subjects.find((s) => s.id === current.subject)?.topics ?? [];
  const at = topics.findIndex((x) => x.id === current.topic);
  const step = (to: LearnTopicSummary | undefined, dir: "prev" | "next") => {
    const Icon = dir === "prev" ? ChevronLeft : ChevronRight;
    const cls = cn("flex w-[46px] flex-none items-center justify-center rounded-lg low:w-10", FLOAT);
    if (!to)
      return (
        <button type="button" disabled aria-label={t(`learn.topic.no_${dir}`)} title={t(`learn.topic.no_${dir}`)} className={cn(cls, "text-muted-foreground opacity-60")}>
          <Icon aria-hidden className="size-5" />
        </button>
      );
    const label = t(`learn.topic.${dir}`, { title: to.title });
    return (
      <TopicLink topic={to} aria-label={label} title={label} className={cn(cls, "hover:bg-chip")}>
        <Icon aria-hidden className="size-5" />
      </TopicLink>
    );
  };
  return (
    <div className="flex min-w-0 items-stretch gap-2">
      <h1 className="sr-only">{current.title}</h1>
      {step(topics[at - 1], "prev")}
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger className={cn("flex min-h-[58px] min-w-0 items-center gap-4 rounded-[17px] px-[18px] py-1 text-left hover:bg-chip low:min-h-12 low:gap-2 low:px-3", FLOAT)} title={t("learn.topic.choose")} data-testid="topic-name">
          <span className="min-w-0">
            <span className="block text-[13px] leading-[1.3] text-muted-foreground">{at < 0 ? current.subjectName : t("learn.topic.place", { subject: current.subjectName, n: at + 1, total: topics.length })}</span>
            <span aria-hidden className="block text-xl leading-tight font-[750] tracking-[-0.01em] low:text-[17px]">
              {current.title}
            </span>
          </span>
          <span className="sr-only">{t("learn.topic.choose")}</span>
          <ChevronDown aria-hidden className="size-5 flex-none" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={12}
            collisionPadding={12}
            aria-label={t("learn.topic.choose")}
            onOpenAutoFocus={(e) => {
              const row = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-row][tabindex="0"]');
              if (!row) return;
              e.preventDefault();
              row.focus({ preventScroll: true });
              row.scrollIntoView?.({ block: "nearest" });
            }}
            className="z-50 h-[min(780px,var(--radix-popover-content-available-height))] w-[min(1130px,calc(100vw-7.5rem))] rounded-[28px] border bg-card p-4 text-card-foreground shadow-[0_30px_90px_rgb(0_0_0/0.35)] outline-none low:p-3"
            data-testid="topic-chooser"
          >
            <Chooser {...props} onDone={() => setOpen(false)} />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {step(at < 0 ? undefined : topics[at + 1], "next")}
    </div>
  );
}

function Chooser({ subjects, current, states, lessons, last, onPin, onDone }: Props & { onDone: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const facts = useFacts();
  const [group, setGroup] = useState(current.subject);
  const [picked, setPicked] = useState(current.topic);
  const total = subjects.reduce((n, s) => n + s.topics.length, 0);
  const topics = subjects.find((s) => s.id === group)?.topics ?? [];
  const at = Math.max(0, topics.findIndex((x) => x.id === picked));
  const topic = topics[at];
  const open = () => {
    if (!topic) return;
    onDone();
    void navigate({ to: "/learn/$subject/$topic", params: { subject: topic.subject, topic: topic.id }, search: {} });
  };
  const keys = useListKeys<HTMLDivElement>(topics.length, at, (to) => setPicked(topics[to]!.id), open);
  const groups = useRef<HTMLDivElement>(null);
  return (
    <div className="grid h-full min-h-0 grid-cols-[250px_minmax(0,1fr)_370px] gap-4 max-[1399px]:grid-cols-[220px_minmax(0,1fr)_320px] narrow:grid-cols-[190px_minmax(0,1fr)_260px] low:gap-3">
      <div className="flex min-h-0 flex-col gap-2">
        <div
          ref={groups}
          className="flex min-h-0 flex-1 flex-col gap-px overflow-auto"
          onKeyDown={(e) => {
            const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (!by) return;
            e.preventDefault();
            const all = [...groups.current!.querySelectorAll<HTMLElement>("button")];
            all[Math.min(all.length - 1, Math.max(0, all.indexOf(document.activeElement as HTMLElement) + by))]?.focus();
          }}
        >
          {subjects.map((s) =>
            s.topics.length > 0 ? (
              <button
                key={s.id}
                type="button"
                aria-pressed={s.id === group}
                onClick={() => {
                  setGroup(s.id);
                  setPicked(s.id === current.subject ? current.topic : s.topics[0]!.id);
                }}
                className={cn("flex min-h-11 flex-none items-center gap-2.5 rounded-[13px] px-3 py-1 text-left text-sm font-semibold low:min-h-9", s.id === group ? "bg-accent-soft text-selected-foreground" : "hover:bg-accent")}
              >
                <span className="min-w-0 flex-1 leading-tight">{s.name}</span>
                <span className="font-mono text-[13px] font-normal text-muted-foreground">
                  {watchedOf(states, s.topics.map((x) => x.id))}/{s.topics.length}
                </span>
              </button>
            ) : (
              <div key={s.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-2 px-3 text-sm text-muted-foreground">
                <span>{s.name}</span>
                <span className="text-[13px]">{t("learn.picker.coming_soon")}</span>
              </div>
            ),
          )}
        </div>
        <Button asChild variant="secondary" className="h-auto min-h-[46px] flex-none whitespace-normal low:min-h-9">
          <Link to="/learn/topics" search={{ topic: current.topic, subject: current.subject }}>
            {t("learn.picker.search_all", { count: total })}
          </Link>
        </Button>
        {onPin && (
          <Button
            variant="secondary"
            className="h-auto min-h-[46px] flex-none whitespace-normal low:min-h-9"
            onClick={() => {
              onPin();
              onDone();
            }}
          >
            {t("learn.picker.keep")}
          </Button>
        )}
      </div>
      <div ref={keys.ref} onKeyDown={keys.onKeyDown} role="listbox" aria-label={subjects.find((s) => s.id === group)?.name} className="flex min-h-0 flex-col gap-[3px] overflow-auto rounded-[20px] border border-card-line bg-accent p-2.5">
        {topics.map((x, k) => {
          const on = k === at, here = x.id === current.topic, s = states.get(x.id);
          return (
            <div key={x.id} role="option" aria-selected={on} tabIndex={on ? 0 : -1} data-row data-topic={x.id} onClick={() => setPicked(x.id)} onDoubleClick={open} className={cn("flex min-h-[53px] flex-none cursor-pointer items-center gap-3 rounded-lg py-1.5 pr-3.5 pl-2.5", on ? "bg-accent-soft hc:outline-2 hc:outline-primary" : "hover:bg-chip")}>
              <TopicMark state={shownState(s, false)} here={here ? "here" : undefined} n={k + 1} className="size-7 rounded-[9px]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] leading-snug font-semibold">{x.title}</span>
                <span className="block text-[13px] text-muted-foreground">{here ? t("learn.picker.here") : [facts({ minutes: s?.minutes }), x.problems.length ? t("learn.topics.problems", { count: x.problems.length }) : ""].filter(Boolean).join(", ")}</span>
              </span>
              {lessons[x.id]?.done && <LessonDone />}
            </div>
          );
        })}
      </div>
      {topic && (
        <TopicPreview topic={topic} states={states} go={goOnOf(topic.id, last, lessons, states)} high="h-[270px] rounded-[20px] low:h-[160px]" className="min-h-0 [&>div]:px-0">
          <Button size="lg" className="h-[54px] w-full text-base low:h-11" onClick={open} data-testid="open-topic">
            <Play aria-hidden className="size-[18px]" />
            {t("learn.picker.open")}
          </Button>
        </TopicPreview>
      )}
    </div>
  );
}
