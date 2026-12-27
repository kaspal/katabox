// The list of problems: only the rows in sight exist, one tab stop, arrow keys move the choice,
// Enter opens it. Two lines a row: the title with its labels, and the pattern.
import { useEffect, useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import type { ProblemSummary } from "@/bindings";
import type { SortKey } from "@/app/router";
import { AssistedLabel } from "@/components/AssistedLabel";
import { Mark } from "@/components/parts";
import { DifficultyLabel, FixLabel, ModeLabel, PackLabel, StatusIcon, usePatternLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AddToListMenu } from "@/practice/shared";

const ROW = 64;
const GRID = "grid grid-cols-[34px_minmax(0,1fr)_auto_84px_36px] items-center gap-x-3.5 narrow:grid-cols-[34px_minmax(0,1fr)_auto_36px] narrow:gap-x-2.5";
const TONE = { solved: "ok", attempted: "warn", todo: "plain" } as const;

export function ProblemList({
  rows,
  loading,
  active,
  onActive,
  onOpen,
  best,
  assisted,
  sort,
  desc,
  empty,
  onClear,
}: {
  rows: ProblemSummary[];
  loading: boolean;
  active: number;
  onActive: (index: number) => void;
  onOpen: (p: ProblemSummary) => void;
  best: Map<string, string>;
  assisted: Set<string>;
  sort: SortKey;
  desc: boolean;
  empty: string;
  onClear?: () => void;
}) {
  const { t } = useTranslation();
  const patternLabel = usePatternLabel();
  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({ count: rows.length, getScrollElement: () => scrollRef.current, estimateSize: () => ROW, overscan: 8, initialRect: { width: 800, height: 700 } });
  // Another filter or order starts at the top, with the choice in sight.
  useEffect(() => {
    if (active === 0) virtualizer.scrollToOffset(0);
    else if (rows.length > 0) virtualizer.scrollToIndex(active, { align: "auto" });
  }, [rows]);

  const move = (index: number) => {
    const next = Math.min(Math.max(index, 0), rows.length - 1);
    onActive(next);
    virtualizer.scrollToIndex(next, { align: "auto" });
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (rows.length === 0 || e.target !== e.currentTarget) return;
    const page = Math.max(1, Math.floor((scrollRef.current?.clientHeight ?? 400) / ROW) - 1);
    const act = {
      ArrowDown: () => move(active + 1),
      ArrowUp: () => move(active - 1),
      PageDown: () => move(active + page),
      PageUp: () => move(active - page),
      Home: () => move(0),
      End: () => move(rows.length - 1),
      Enter: () => onOpen(rows[active]),
    }[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  };
  const head = (key: SortKey | null, label: string) => (
    <span role="columnheader" aria-sort={key && sort === key ? (desc ? "descending" : "ascending") : undefined}>
      {label}
    </span>
  );

  return (
    <div
      role="grid"
      aria-label={t("library.table")}
      aria-rowcount={rows.length + 1}
      aria-activedescendant={rows[active] ? `problem-row-${rows[active].id}` : undefined}
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-describedby="problem-list-keys"
      className="relative flex min-h-0 flex-1 flex-col rounded-xl focus-visible:outline-offset-0"
    >
      <span id="problem-list-keys" className="sr-only">
        {t("library.keyboardHint")}
      </span>
      <div role="rowgroup" className="sr-only">
        <div role="row" aria-rowindex={1}>
          {head(null, t("library.columns.status"))}
          {head("title", t("library.columns.title"))}
          {head("pattern", t("library.columns.pattern"))}
          {head(null, t("problems.best"))}
          {head("difficulty", t("library.columns.difficulty"))}
          {head(null, t("practice.lists.addTo"))}
        </div>
      </div>
      {loading ? (
        <div className="flex flex-col gap-2 p-2" aria-busy="true" aria-label={t("common.loading")}>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center text-muted-foreground">
          <p className="max-w-prose">{empty}</p>
          {onClear && (
            <Button variant="secondary" onClick={onClear}>
              {t("library.clear")}
            </Button>
          )}
        </div>
      ) : (
        <div ref={scrollRef} role="rowgroup" className="min-h-0 flex-1 overflow-auto">
          <div style={{ height: virtualizer.getTotalSize(), position: "relative" }}>
            {virtualizer.getVirtualItems().map((item) => {
              const p = rows[item.index], on = item.index === active, time = best.get(p.id);
              return (
                <div
                  key={p.id}
                  id={`problem-row-${p.id}`}
                  role="row"
                  aria-rowindex={item.index + 2}
                  aria-selected={on}
                  onClick={() => onActive(item.index)}
                  onDoubleClick={() => onOpen(p)}
                  className={cn("group absolute inset-x-0 cursor-default grid-rows-[1fr_1fr] rounded-xl px-3.5 py-2 narrow:px-2", GRID, on ? "bg-accent-soft ring-2 ring-primary ring-inset" : "hover:bg-accent")}
                  style={{ height: ROW, transform: `translateY(${item.start}px)` }}
                >
                  <div role="gridcell" className="row-span-2">
                    <Mark tone={TONE[p.status ?? "todo"]} title={t(`status.${p.status ?? "todo"}`)}>
                      <StatusIcon status={p.status} />
                    </Mark>
                  </div>
                  <div role="gridcell" className="col-start-2 row-start-1 flex min-w-0 items-center gap-2 self-end text-[15px] font-semibold">
                    <span className="truncate" title={p.title}>
                      {p.title}
                    </span>
                    {assisted.has(p.id) && <AssistedLabel compact />}
                    <ModeLabel mode={p.mode} compact />
                    <FixLabel fix={p.fix} />
                    <PackLabel pack={p.pack} />
                  </div>
                  <div role="gridcell" className="col-start-2 row-start-2 min-w-0 self-start truncate text-[13px] text-muted-foreground">
                    {patternLabel(p.pattern)}
                  </div>
                  <div role="gridcell" className="col-start-3 row-span-2 row-start-1 text-[13px] text-muted-foreground tabular-nums narrow:hidden">
                    {time && <span title={t("problems.best_long", { time })}>{t("problems.best_short", { time })}</span>}
                  </div>
                  <div role="gridcell" className="col-start-4 row-span-2 row-start-1 narrow:col-start-3">
                    <DifficultyLabel difficulty={p.difficulty} className="text-[13px] font-bold" />
                  </div>
                  <div
                    role="gridcell"
                    className={cn("col-start-5 row-span-2 row-start-1 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100 narrow:col-start-4", !on && "opacity-0")}
                    onDoubleClick={(e) => e.stopPropagation()}
                  >
                    <AddToListMenu problem={p.id} tabIndex={on ? 0 : -1} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
