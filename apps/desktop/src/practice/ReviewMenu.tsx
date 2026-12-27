// Every review that is due, each with review, snooze and remove: behind "…" on Practice and
// on Home.
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Clock, Ellipsis, Play, Trash2 } from "lucide-react";
import type { ReviewItem } from "@/bindings";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useReviewActions } from "@/lib/practice";

export function ReviewMenu({ due, className }: { due: ReviewItem[]; className?: string }) {
  const { t } = useTranslation();
  const actions = useReviewActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={className} aria-label={t("home.fresh.reviewMore")} title={t("home.fresh.reviewMore")}>
          <Ellipsis aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-96 overflow-y-auto">
        {due.map(({ problem }) => (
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
  );
}
