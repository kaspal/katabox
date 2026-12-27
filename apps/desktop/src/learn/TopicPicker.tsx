// The open list beside a lesson (ADR 0029, 0052; mockup N3 "list open"): a filter, then every
// subject; the current subject lists its topics with their state. Subjects with no topics
// yet say "Coming soon" and are not links. It opens from the topic chooser ("Keep the list
// open") and closes with "Hide".
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import type { LearnSubject } from "@/bindings";
import { Card } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Lessons } from "./engine/progress";
import { LessonDone } from "./lesson/LessonDone";
import { StateDot, TopicLink } from "./parts";
import { shownState, watchedOf, type States } from "./states";

export function TopicPicker({
  subjects,
  current,
  states,
  lessons,
  onHide,
}: {
  subjects: LearnSubject[];
  current: { subject: string; topic: string };
  states: States;
  /** Guided lessons finished get a second mark (ADR 0050). */
  lessons: Lessons;
  onHide: () => void;
}) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("");
  const q = filter.trim().toLowerCase();
  const matches = (title: string) => q === "" || title.toLowerCase().includes(q);

  return (
    <Card as="nav" aria-label={t("learn.picker.label")} className="flex h-full flex-col gap-2 overflow-hidden p-3" data-testid="topic-list">
      <div className="flex flex-none items-center justify-between pl-3">
        <span className="font-bold">{t("learn.picker.label")}</span>
        <Button variant="ghost" size="sm" className="text-link" onClick={onHide}>
          {t("learn.picker.hide")}
        </Button>
      </div>
      <label className="mx-1 flex h-10 flex-none items-center gap-2 rounded-lg bg-accent px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring">
        <Search aria-hidden className="size-4 flex-none" />
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("learn.picker.filter")} aria-label={t("learn.picker.filter")} className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground" />
      </label>
      <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-auto text-sm">
        {subjects.map((s) => {
          const topics = s.topics.filter((tp) => matches(tp.title));
          const open = s.id === current.subject || (q !== "" && topics.length > 0);
          if (q !== "" && topics.length === 0) return null;
          const first = s.topics[0];
          return (
            <li key={s.id}>
              {first ? (
                <TopicLink topic={first} aria-expanded={open} className={cn("flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-1 font-semibold hover:bg-accent", !open && "text-muted-foreground")}>
                  <span>{s.name}</span>
                  <span className="flex-none font-mono text-[13px] font-normal text-muted-foreground">
                    {watchedOf(states, s.topics.map((tp) => tp.id))}/{s.topics.length}
                  </span>
                </TopicLink>
              ) : (
                <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-2 px-3 py-1 text-muted-foreground">
                  {/* A long one-word name cannot wrap; the label moves to its own line instead. */}
                  <span className="min-w-0">{s.name}</span>
                  <span className="ml-auto flex-none text-[13px] whitespace-nowrap">{t("learn.picker.coming_soon")}</span>
                </div>
              )}
              {open && topics.length > 0 && (
                <ul className="mb-1 flex flex-col gap-px">
                  {topics.map((tp) => {
                    const on = tp.id === current.topic, state = shownState(states.get(tp.id), false);
                    return (
                      <li key={tp.id}>
                        <TopicLink topic={tp} aria-current={on ? "page" : undefined} title={t(`learn.state.${state}`)} className={cn("flex min-h-[34px] items-center gap-2.5 rounded-lg py-1 pr-3 pl-5 hover:bg-accent", on && "bg-accent-soft font-semibold text-selected-foreground")}>
                          <StateDot state={state} here={on} />
                          <span className="min-w-0 flex-1">{tp.title}</span>
                          <span className="sr-only">, {t(`learn.state.${state}`)}</span>
                          {lessons[tp.id]?.done && <LessonDone />}
                        </TopicLink>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
