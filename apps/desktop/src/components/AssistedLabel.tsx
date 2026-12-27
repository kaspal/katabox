// "With help" (ADR 0045): the learner chose "Show anyway" on a held-back tutor answer for this
// problem. A label only: solved status, verdicts and streaks never change.
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { HandHelping } from "lucide-react";
import { useAiAssisted } from "@/lib/queries";
import { cn } from "@/lib/utils";

/** The problems marked assisted (local user.db; no network). */
export function useAssistedSet(): Set<string> {
  const q = useAiAssisted();
  return useMemo(() => new Set((q.data ?? []).map((a) => a.problem_id)), [q.data]);
}

export function AssistedLabel({ compact = false, className }: { compact?: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[13px] text-muted-foreground", className)}
      title={t("tutor.assisted.title")}
      data-testid="assisted-label"
    >
      <HandHelping aria-hidden className="size-3.5" />
      {compact ? <span className="sr-only">{t("tutor.assisted.label")}</span> : t("tutor.assisted.label")}
    </span>
  );
}
