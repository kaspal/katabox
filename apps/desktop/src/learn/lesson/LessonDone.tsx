// The small "lesson done" mark (ADR 0050): the topic picker, the Learn index and Home's path.
import { useTranslation } from "react-i18next";
import { BookCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function LessonDone({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <span role="img" aria-label={t("learn.lesson.done")} title={t("learn.lesson.done")} className="inline-flex flex-none" data-testid="lesson-done">
      <BookCheck aria-hidden className={cn("size-3.5 text-verdict-accepted", className)} />
    </span>
  );
}
