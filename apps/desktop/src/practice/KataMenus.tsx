// "Kata from a pattern" and "Kata from a list": a choice starts it (ADR 0033, 0052).
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ChevronDown } from "lucide-react";
import type { KataOptions, KataSource } from "@/bindings";
import { usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

function SourceMenu({ label, sources, name, none, disabled, onPick }: { label: string; sources: KataSource[]; name: (s: KataSource) => string; none: React.ReactNode; disabled: boolean; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" className="h-[42px] px-[18px]" disabled={disabled}>
          {label}
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-96 min-w-64 overflow-y-auto">
        {sources.length === 0 ? (
          <div className="max-w-72 px-3 py-2 text-[13px] text-muted-foreground">{none}</div>
        ) : (
          sources.map((s) => (
            <DropdownMenuItem key={s.id} onSelect={() => onPick(s.id)} className="justify-between gap-6">
              {name(s)}
              <span className="text-[13px] text-muted-foreground tabular-nums">{t("practice.hub.kata.solved", { count: s.solved })}</span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Off while a kata runs or before the first solve; the reason stands beside them. */
export function KataMenus({ options, busy, onStart }: { options: KataOptions | undefined; busy: boolean; onStart: (kind: "pattern" | "list", source: string) => void }) {
  const { t } = useTranslation();
  const patternLabel = usePatternLabel();
  const off = busy || !options || options.running !== null || options.daily.length === 0;
  return (
    <div className="flex flex-wrap gap-3" data-testid="kata-sets">
      <SourceMenu label={t("practice.hub.kata.fromPattern")} sources={options?.patterns ?? []} name={(s) => patternLabel(s.id)} none={t("kata.daily.none")} disabled={off} onPick={(id) => onStart("pattern", id)} />
      <SourceMenu
        label={t("practice.hub.kata.fromList")}
        sources={options?.lists ?? []}
        name={(s) => s.name ?? ""}
        none={
          <>
            <p>{t("kata.sets.noLists")}.</p>
            <DropdownMenuItem asChild className="mt-1 px-0 font-semibold text-link">
              <Link to="/library" search={{ view: "lists" }}>{t("practice.hub.kata.toLists")}</Link>
            </DropdownMenuItem>
          </>
        }
        disabled={off}
        onPick={(id) => onStart("list", id)}
      />
    </div>
  );
}
