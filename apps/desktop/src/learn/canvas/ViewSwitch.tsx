// Iso or 2D: on the Learn stage, and over the debugger's drawings.
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { TopicView } from "../iso/useTopicView";
import { SOFT } from "./look";

export function ViewSwitch({ view, onView, small }: { view: TopicView; onView: (v: TopicView) => void; small?: boolean }) {
  const { t } = useTranslation();
  return (
    <div role="radiogroup" aria-label={t("learn.stage.view")} className={cn("flex gap-0.5 bg-popover p-1", small ? "rounded-xl" : "rounded-2xl", SOFT)} data-testid="view-switch">
      {(["iso", "2d"] as const).map((v) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={view === v}
          onClick={() => onView(v)}
          className={cn("font-semibold", small ? "h-6 rounded-lg px-2.5 text-xs" : "h-9 rounded-xl px-4 text-sm", view === v ? "bg-foreground text-background" : "text-foreground hover:bg-accent")}
        >
          {t(`learn.stage.views.${v}`)}
        </button>
      ))}
    </div>
  );
}
