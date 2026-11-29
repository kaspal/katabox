// Database tables (the Databases subject, ADR 0029): the input tables side by side, any
// helper table (a hash index, the groups), and the query's result below, growing as rows
// are produced. Rows carry the usual roles: the row being processed (`key`), rows read or
// matched (`compare`, dashed), rows just written (`swap`, solid), rows done (`sorted`) and
// rows left out (`out`). Real HTML tables, so screen readers read them as tables.
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { Relation, Role } from "../engine/types";
import { SceneFallback, sceneSummary, type SceneProps } from "./common";
import { roleFam } from "../stage/tiles";

function rowStyle(role: Role | undefined, instant: boolean): CSSProperties {
  const r = role ?? "idle";
  const strong = r === "key" || r === "compare" || r === "swap";
  return {
    // Stage sheet rows: a role's family tint with the tile text colour; the active row is
    // outlined in ink (dashed while it is read or matched).
    background: r === "idle" ? undefined : roleFam(r, strong ? "base" : "top"),
    color: r === "idle" ? undefined : "var(--on-fam)",
    outline: strong ? `2px ${r === "compare" ? "dashed" : "solid"} var(--ol)` : undefined,
    outlineOffset: -2,
    opacity: r === "out" ? 0.6 : 1,
    transition: instant ? "none" : "background-color 200ms ease, opacity 200ms ease",
  };
}

/** A table as a stage "sheet card": ink outline, a hard drop and a tinted header. */
function RelationTable({
  table,
  testId,
  instant,
  result,
}: {
  table: Relation;
  testId: string;
  instant: boolean;
  result?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <table
      className="border-separate border-spacing-0 rounded-xl border-[1.5px] border-ol bg-card font-mono text-xs shadow-[0_3px_0_var(--ol)] [&_th:first-child]:rounded-tl-[10px] [&_th:last-child]:rounded-tr-[10px] [&_tr:last-child_td:first-child]:rounded-bl-[10px] [&_tr:last-child_td:last-child]:rounded-br-[10px]"
      data-testid={testId}
      data-sheet={result ? "result" : "input"}
    >
      <caption className="mb-1.5 text-left font-sans text-xs font-semibold text-muted-foreground">
        {t(`learn.stage.rows.${table.label}`)}
      </caption>
      <thead>
        <tr>
          {table.columns.map((c) => (
            <th key={c} scope="col" className="border-b-[1.5px] border-ol px-2 py-1 text-left font-semibold"
              style={{ background: result ? "var(--fam-green-top)" : "var(--fam-blue-top)", color: "var(--on-fam)" }}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.length === 0 ? (
          <tr>
            <td colSpan={table.columns.length} className="border-t border-border px-2 py-1 text-muted-foreground">
              —
            </td>
          </tr>
        ) : (
          table.rows.map((row) => (
            <tr key={row.id} data-role={row.role ?? "idle"} style={rowStyle(row.role, instant)}>
              {row.cells.map((v, k) => (
                <td key={k} className="border-t border-border px-2 py-1 text-right">
                  {v === null ? "NULL" : v}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}

export function RelationsScene({ step, instant, def }: SceneProps) {
  const { t } = useTranslation();
  const rel = step.relations;
  return (
    <div className="relative w-full" data-testid="relations-scene">
      <div role="group" aria-label={sceneSummary(t, step)} className="space-y-4">
        {rel && (
          <>
            <div className="flex flex-wrap items-start justify-center gap-6">
              {rel.tables.map((table, k) => (
                <RelationTable key={k} table={table} testId={`relation-${k}`} instant={instant} />
              ))}
            </div>
            <div className="flex justify-center">
              <RelationTable table={rel.result} testId="relation-result" instant={instant} result />
            </div>
          </>
        )}
      </div>
      <SceneFallback t={t} step={step} def={def} />
    </div>
  );
}
