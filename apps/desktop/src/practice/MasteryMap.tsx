// Progress → Overview → mastery map (Stage K4, screen 7): one block per Learn subject, one
// stage tile per topic; a topic watched to the end (`learn.viewed`) is a solid green tile,
// the rest are sand outlines. Each block says its count in words, never by colour alone.
import { Suspense, lazy, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewed } from "@/learn/engine/progress";
import { useLearnCatalog } from "@/lib/queries";

const MasteryIso = lazy(() => import("@/practice/MasteryIso"));

export function MasteryMap() {
  const { t } = useTranslation();
  const catalog = useLearnCatalog();
  const { viewed } = useViewed();
  const seen = useMemo(() => new Set(viewed), [viewed]);
  const [view, setView] = useState<"2d" | "iso">("2d");
  if (catalog.isPending) return <Skeleton className="h-28 w-full" />;
  if (catalog.error) return <ErrorNotice error={catalog.error} onRetry={() => void catalog.refetch()} />;
  const blocks = (catalog.data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    total: s.topics.length,
    done: s.topics.filter((tp) => seen.has(tp.id)).length,
  }));
  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label={t("learn.stage.view")} className="flex w-fit overflow-hidden rounded-[11px] border-[1.5px] border-ol bg-chip font-mono text-xs font-bold" data-testid="mastery-view">
        {(["2d", "iso"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={view === v}
            onClick={() => setView(v)}
            className={view === v ? "bg-foreground px-2.5 py-1 text-background" : "px-2.5 py-1 text-foreground hover:bg-accent"}
          >
            {t(`learn.stage.views.${v}`)}
          </button>
        ))}
      </div>
      {view === "iso" ? (
        <Suspense fallback={<Skeleton className="h-64 w-full" />}>
          <MasteryIso blocks={blocks} label={t("progress.mastery.isoLabel", { done: blocks.reduce((a, b) => a + b.done, 0), total: blocks.reduce((a, b) => a + b.total, 0) })} />
        </Suspense>
      ) : (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3" data-testid="mastery-map">
      {(catalog.data ?? []).map((s) => {
        const done = s.topics.filter((tp) => seen.has(tp.id)).length;
        const text = t("progress.learn.viewed", { viewed: done, total: s.topics.length });
        return (
          <li key={s.id} data-testid={`mastery-${s.id}`} data-done={done}>
            <Link
              to="/learn"
              className="block rounded-xl border-[1.5px] border-border bg-panel2 p-2.5 hover:border-ol"
              aria-label={`${s.name}: ${text}`}
            >
              <span aria-hidden className="flex flex-wrap gap-[3px]">
                {s.topics.map((tp) => (
                  <span
                    key={tp.id}
                    className="block size-3 rounded-[3px] border-[1.3px]"
                    style={
                      seen.has(tp.id)
                        ? { background: "var(--fam-green-base)", borderColor: "var(--ol)", boxShadow: "0 1.5px 0 var(--fam-green-side)" }
                        : { background: "var(--chip)", borderColor: "var(--border)" }
                    }
                  />
                ))}
              </span>
              <span className="mt-2 block truncate text-xs font-semibold">{s.name}</span>
              <span className="block font-mono text-[11px] text-muted-foreground">{text}</span>
            </Link>
          </li>
        );
      })}
    </ul>
      )}
    </div>
  );
}

const MONOGRAM: Record<string, { text: string; fam: string }> = {
  python: { text: "Py", fam: "blue" },
  typescript: { text: "TS", fam: "yellow" },
  php: { text: "PHP", fam: "violet" },
  rust: { text: "Rs", fam: "orange" },
  sql: { text: "SQL", fam: "green" },
};

/** A language's monogram tile (stage screens 7 and 8). */
export function Monogram({ language }: { language: string }) {
  const m = MONOGRAM[language] ?? { text: language.slice(0, 2), fam: "sand" };
  return (
    <span
      aria-hidden
      className="grid size-8 flex-none place-items-center rounded-[9px] border-[1.5px] border-ol font-mono text-[11px] font-extrabold"
      style={{ background: `var(--fam-${m.fam}-top)`, color: "var(--on-fam)", boxShadow: `0 2px 0 var(--fam-${m.fam}-side)` }}
      data-monogram={language}
    >
      {m.text}
    </span>
  );
}
