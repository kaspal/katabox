// Settings → Appearance: the theme as small previews of Paper, Ink and Blueprint (ADR 0042),
// so you see what you pick. Each preview is drawn with the theme's own tokens: the preview
// element carries the theme's class (`.theme-paper`, `.dark`, `.dark.blueprint`), never a
// literal colour. A radio group: arrows move, the name is the accessible label.
import { useTranslation } from "react-i18next";
import { DraftingCompass, Monitor, Moon, Sun } from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { THEMES, type ThemePref } from "@/lib/prefs";
import { cn } from "@/lib/utils";

export const THEME_ICON: Record<ThemePref, typeof Sun> = {
  paper: Sun,
  ink: Moon,
  blueprint: DraftingCompass,
  system: Monitor,
};

const THEME_CLASS: Record<Exclude<ThemePref, "system">, string> = {
  paper: "theme-paper",
  ink: "dark",
  blueprint: "dark blueprint",
};

/** A miniature window: page, an inset panel, a heading bar and the primary pill. */
function Mini({ theme, className }: { theme: Exclude<ThemePref, "system">; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(THEME_CLASS[theme], "block h-full w-full bg-background p-2.5 text-left", className)}
      data-preview={theme}
    >
      <span className="mb-2 block h-1.5 w-1/2 rounded-full bg-foreground" />
      <span className="flex h-[calc(100%-1rem)] items-end rounded-md border border-border bg-card p-1.5">
        <span className="block h-2.5 w-7 rounded-[5px] border border-ol bg-primary" />
      </span>
    </span>
  );
}

export function ThemePicker({ value, onChange }: { value: ThemePref; onChange: (t: ThemePref) => void }) {
  const { t } = useTranslation();
  return (
    <ToggleGroup
      type="single"
      aria-label={t("theme.label")}
      value={value}
      onValueChange={(v) => v && onChange(v as ThemePref)}
      className="flex-wrap items-start gap-3"
      data-testid="theme-picker"
    >
      {THEMES.map((th) => (
        <ToggleGroupItem
          key={th}
          value={th}
          aria-label={t(`theme.${th}`)}
          title={t(`theme.hints.${th}`)}
          className="h-auto flex-col gap-1.5 rounded-xl bg-transparent p-0 hover:bg-transparent data-[state=on]:bg-transparent data-[state=on]:text-foreground"
        >
          <span className="relative block h-[62px] w-[100px] overflow-hidden rounded-xl border-[1.5px] border-border in-data-[state=on]:border-primary in-data-[state=on]:shadow-[0_0_0_1.5px_var(--primary)]">
            {th === "system" ? (
              <>
                <Mini theme="paper" className="absolute inset-0 [clip-path:polygon(0_0,100%_0,0_100%)]" />
                <Mini theme="ink" className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
              </>
            ) : (
              <Mini theme={th} />
            )}
          </span>
          <span className="text-xs font-medium">{t(`theme.${th}`)}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
