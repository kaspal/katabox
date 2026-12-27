// Follow-up variants (expansion M5, ADR 0035): harder siblings of a problem, shown as
// "Base problem, Follow-up 1, Follow-up 2" once there are any, and on a follow-up's own page
// what it adds, with the way back to its base.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GitBranchPlus, Lock } from "lucide-react";
import type { ProblemView } from "@/bindings";
import { DifficultyLabel } from "@/components/Semantic";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useProblem } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { SlimBar } from "@/workspace/layout/SlimBar";

const item = "inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold";
const tab = (on: boolean) => cn(item, on ? "bg-chip" : "text-muted-foreground hover:bg-accent hover:text-foreground");

/** One line: the links between a base and its follow-ups, and what a follow-up is. Nothing
 * for a problem without any. */
export function FollowupBar({ problem }: { problem: ProblemView }) {
  const { t } = useTranslation();
  const baseId = problem.parent ?? problem.id;
  const base = useProblem(baseId, problem.parent !== null);
  const source = problem.parent ? base.data : problem;
  const followups = source?.followups ?? [];
  if (followups.length === 0 && !problem.parent) return null;
  return (
    <SlimBar icon={<GitBranchPlus />} data-testid="followup-bar" className="gap-y-0">
      {followups.length > 0 && (
        <nav aria-label={t("followup.nav")} className="flex flex-wrap items-center gap-1" data-testid="followup-tabs">
          <Link to="/problems/$problemId" params={{ problemId: baseId }} aria-current={problem.id === baseId ? "page" : undefined} className={tab(problem.id === baseId)}>
            {t("followup.base")}
          </Link>
          {followups.map((f, i) => {
            const label = t("followup.n", { n: i + 1 });
            if (!f.unlocked)
              return (
                <Tooltip key={f.id}>
                  <TooltipTrigger asChild>
                    <span className={cn(item, "text-muted-foreground")} tabIndex={0} data-testid="followup-locked">
                      <Lock aria-hidden className="size-3.5" />
                      {label}
                      <span className="sr-only">{t("followup.locked")}</span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t("followup.locked")}</TooltipContent>
                </Tooltip>
              );
            return (
              <Link key={f.id} to="/problems/$problemId" params={{ problemId: f.id }} aria-current={problem.id === f.id ? "page" : undefined} className={tab(problem.id === f.id)} title={f.title}>
                {label}
                <DifficultyLabel difficulty={f.difficulty} />
              </Link>
            );
          })}
        </nav>
      )}
      {problem.parent && (
        <p className="min-w-0 flex-1 basis-72 text-muted-foreground" data-testid="followup-banner">
          {t("followup.of")}{" "}
          <Link to="/problems/$problemId" params={{ problemId: problem.parent }} className="font-semibold text-link hover:underline">
            {base.data?.title ?? problem.parent}
          </Link>
          . {t("followup.intro")}
        </p>
      )}
    </SlimBar>
  );
}
