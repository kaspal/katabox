// Semantic badges (ADR 0012): color is always paired with an icon and a text label.
import { useTranslation } from "react-i18next";
import { Bug, Database, Package, SquareTerminal } from "lucide-react";
import type { Difficulty, ProblemMode, ProblemStatus } from "@/bindings";
import { cn } from "@/lib/utils";

const DIFFICULTY = {
  easy: { bars: 1, className: "text-difficulty-easy" },
  medium: { bars: 2, className: "text-difficulty-medium" },
  hard: { bars: 3, className: "text-difficulty-hard" },
} as const;

/** Three rising bars; the first `filled` are solid, the rest in the input line colour
 * (never invisible). */
export function DifficultyBars({ filled, className }: { filled: number; className?: string }) {
  return (
    <svg viewBox="0 0 14 14" aria-hidden className={cn("size-3.5", className)} data-filled={filled}>
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={1 + i * 4.5}
          y={9 - i * 3.5}
          width="3"
          height={4 + i * 3.5}
          rx="0.75"
          fill={i < filled ? "currentColor" : "var(--input)"}
        />
      ))}
    </svg>
  );
}

export function DifficultyLabel({
  difficulty,
  className,
}: {
  difficulty: Difficulty;
  className?: string;
}) {
  const { t } = useTranslation();
  const d = DIFFICULTY[difficulty] ?? { bars: 0, className: "" };
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium", d.className, className)}>
      <DifficultyBars filled={d.bars} />
      {t(`difficulty.${difficulty}`)}
    </span>
  );
}

/** "Program · stdin/stdout" for a program problem (ADR 0028); nothing for a function. An
 * icon and text, no colour of its own. `compact` shows the short word. */
export function ModeLabel({
  mode,
  compact,
  className,
}: {
  mode: ProblemMode;
  compact?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  if (mode === "function") return null;
  const sql = mode === "sql";
  const Icon = sql ? Database : SquareTerminal;
  const badge = t(sql ? "mode.sqlBadge" : "mode.badge");
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground", className)}
      data-testid="mode-label"
      title={badge}
    >
      <Icon aria-hidden className="size-3.5" />
      {compact ? t(sql ? "mode.sql" : "mode.program") : badge}
    </span>
  );
}

/** The "Fix the bug" badge (expansion M6): an icon with a text label, never colour alone. */
export function FixLabel({ fix, className }: { fix: boolean; className?: string }) {
  const { t } = useTranslation();
  if (!fix) return null;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground", className)}
      data-testid="fix-label"
      title={t("fix.badgeTitle")}
    >
      <Bug aria-hidden className="size-3.5" />
      {t("fix.badge")}
    </span>
  );
}

/** A pack problem's badge (expansion M11, T10): which pack it came from, always shown. */
export function PackLabel({ pack, className }: { pack: string | null; className?: string }) {
  const { t } = useTranslation();
  if (!pack) return null;
  return (
    <span
      className={cn("inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground", className)}
      data-testid="pack-label"
      title={t("packs.badgeTitle", { pack })}
    >
      <Package aria-hidden className="size-3.5" />
      {t("packs.badge", { pack })}
    </span>
  );
}

/** Status icon with an accessible label; `null` means not attempted yet. Each status has its
 * own shape (stage): solved is a check in a filled, outlined disc, attempted a half ring,
 * not started a dashed ring. */
export function StatusIcon({ status }: { status: ProblemStatus | null }) {
  const { t } = useTranslation();
  if (status === "solved") {
    return (
      <svg viewBox="0 0 16 16" role="img" aria-label={t("status.solved")} className="size-4 text-status-solved" data-status="solved">
        <circle cx="8" cy="8" r="6.6" fill="var(--ok)" stroke="var(--ol)" strokeWidth="1.3" />
        <path d="M5 8.3 7.1 10.3 11 6" fill="none" stroke="var(--on-ok)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (status === "attempted") {
    return (
      <svg viewBox="0 0 16 16" role="img" aria-label={t("status.attempted")} className="size-4 text-status-attempted" data-status="attempted">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="2" />
        <path d="M8 2a6 6 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label={t("status.todo")} className="size-4 text-muted-foreground" data-status="todo">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="2.6 2.1" />
    </svg>
  );
}

/** A tag id ("hash-map") in the UI language; unknown ids show as written. */
export function useTagLabel() {
  const { t, i18n } = useTranslation();
  return (id: string) =>
    i18n.exists(`tag.names.${id}`) ? t(`tag.names.${id}` as "tag.label") : id;
}

/** A pattern id ("two-pointers") in the UI language; unknown ids show as written. */
export function usePatternLabel() {
  const { t, i18n } = useTranslation();
  return (id: string) =>
    i18n.exists(`pattern.${id}`) ? t(`pattern.${id}` as "pattern.label") : id;
}
