// Iso or 2D: on the Learn stage, and over the debugger's drawings.
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { TopicView } from "./useTopicView";
import { FLOAT, SOFT } from "./look";

export function ViewSwitch({ view, onView, small }: { view: TopicView; onView: (v: TopicView) => void; small?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t("learn.stage.view")} className={cn("flex gap-1 bg-popover p-1", small ? cn("rounded-xl", SOFT) : cn("rounded-2xl", FLOAT))} data-testid="view-switch">
      {(["iso", "2d"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={view === v}
          onClick={() => onView(v)}
          className={cn("font-semibold", small ? "h-8 rounded-lg px-3 text-[13px]" : "h-[38px] min-w-[50px] rounded-xl px-3 text-sm", view === v ? "bg-pick text-pick-foreground" : "text-foreground hover:bg-chip")}
        >
          {t(`learn.stage.views.${v}`)}
        </button>
      ))}
    </div>
  );
}
