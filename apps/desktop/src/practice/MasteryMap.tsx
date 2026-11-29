// Progress → Overview → mastery map (Stage K4, screen 7): one block per Learn subject, one
// stage tile per topic; a topic watched to the end (`learn.viewed`) is a solid green tile,
// the rest are sand outlines. Each block says its count in words, never by colour alone.
import { useMemo } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Skeleton } from "@/components/ui/skeleton";
import { useViewed } from "@/learn/engine/progress";
import { useLearnCatalog } from "@/lib/queries";

export function MasteryMap() {
  const { t } = useTranslation();
  const catalog = useLearnCatalog();
  const { viewed } = useViewed();
  const seen = useMemo(() => new Set(viewed), [viewed]);
  if (catalog.isPending) return <Skeleton className="h-28 w-full" />;
  if (catalog.error) return <ErrorNotice error={catalog.error} onRetry={() => void catalog.refetch()} />;
  return (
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
