// A topic beside a list (ADR 0052): its own scene, playing once, and what it is about. Used
// by All topics and by the lesson's topic chooser.
import { useTranslation } from "react-i18next";
import type { LearnTopicSummary } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { useLearnTopic } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { blurbOf } from "./blurb";
import { TopicTraits, UseItHere, useFacts, type GoOn } from "./parts";
import { shownState, type States } from "./states";
import Showcase from "./thumb/Showcase";

export function TopicPreview({ topic, states, go, high, children, className }: { topic: LearnTopicSummary; states: States; go: GoOn; /** The picture's height. */ high: string; /** The buttons, at the bottom. */ children: React.ReactNode; className?: string }) {
  const { t } = useTranslation();
  const facts = useFacts();
  const view = useLearnTopic(topic.id);
  const s = states.get(topic.id);
  const state = shownState(s, false);
  return (
    <div className={cn("flex min-h-0 flex-col", className)} data-testid="topic-preview" data-topic={topic.id}>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <Showcase topic={topic.id} className={cn("flex-none bg-panel2", high)} />
        <div className="flex flex-col gap-3 px-6 pt-5 pb-4">
          <div>
            <h2 className="text-2xl leading-tight font-[750] tracking-[-0.015em]">{topic.title}</h2>
            <p className="mt-1 font-semibold text-link">{go.kind === "step" ? t("learn.topics.started", { step: go.step, total: go.total }) : t(`learn.state.${state}`)}</p>
          </div>
          {view.error && <ErrorNotice error={view.error} onRetry={() => void view.refetch()} />}
          {view.data && (
            <>
              <p className="text-base leading-normal">{blurbOf(view.data.topic.theory)}</p>
              <p className="font-mono text-[13px] text-muted-foreground">{facts({ cost: view.data.topic.complexity.average, steps: s?.steps, minutes: s?.minutes })}</p>
              <TopicTraits topic={view.data.topic} />
              <UseItHere problems={view.data.problems} className="rounded-xl border border-card-line bg-accent p-3" />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-none flex-col gap-3 px-6 pt-2 pb-6">{children}</div>
    </div>
  );
}
