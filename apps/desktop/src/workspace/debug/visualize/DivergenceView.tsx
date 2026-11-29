// The first divergence, side by side (D3): your stop and the reference's at the first place
// they disagree, the differing variable outlined; or the two return values; or "no difference".
import { useTranslation } from "react-i18next";
import type { Divergence, Side } from "@/workspace/debug/visualize/divergence";

function Vars({ vars, mark }: { vars: Record<string, string>; mark: string | null }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 font-mono text-xs">
      {Object.entries(vars).map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd
            className={k === mark ? "rounded px-1 outline-2 outline-[var(--bad)] outline-dashed" : undefined}
            data-diff={k === mark || undefined}
          >
            {v}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Card({ title, children, testId }: { title: string; children: React.ReactNode; testId: string }) {
  return (
    <section className="min-w-0 flex-1 space-y-2 rounded-xl border-[1.5px] border-border bg-panel2 p-3" data-testid={testId}>
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h4>
      {children}
    </section>
  );
}

export function DivergenceView({ d, mine, reference }: { d: Divergence; mine: Side; reference: Side }) {
  const { t } = useTranslation();
  const summary =
    d.kind === "variable"
      ? t("debug.compare.variable", { name: d.name, n: d.index + 1 })
      : d.kind === "stops"
        ? t("debug.compare.stops", { mine: d.mine, reference: d.reference })
        : d.kind === "return"
          ? t(d.namesMatched ? "debug.compare.return" : "debug.compare.returnOnly")
          : t(d.namesMatched ? "debug.compare.none" : "debug.compare.noneReturnOnly");
  const at = d.kind === "variable" ? d.index : null;
  return (
    <div className="space-y-3" data-testid="divergence" data-kind={d.kind}>
      <p className="text-sm font-semibold" role="status">
        {summary}
      </p>
      <div className="flex flex-wrap gap-3">
        <Card title={t("debug.compare.mine")} testId="divergence-mine">
          {at !== null && mine.stops[at] ? (
            <>
              <p className="text-xs text-muted-foreground">{t("debug.compare.at", { n: at + 1, line: mine.stops[at]!.line })}</p>
              <Vars vars={mine.stops[at]!.vars} mark={d.kind === "variable" ? d.name : null} />
            </>
          ) : (
            <p className="font-mono text-xs">{t("debug.compare.returned", { value: mine.returned ?? "—" })}</p>
          )}
        </Card>
        <Card title={t("debug.visualize.referenceTag")} testId="divergence-reference">
          {at !== null && reference.stops[at] ? (
            <>
              <p className="text-xs text-muted-foreground">{t("debug.compare.at", { n: at + 1, line: reference.stops[at]!.line })}</p>
              <Vars vars={reference.stops[at]!.vars} mark={d.kind === "variable" ? d.name : null} />
            </>
          ) : (
            <p className="font-mono text-xs">{t("debug.compare.returned", { value: reference.returned ?? "—" })}</p>
          )}
        </Card>
      </div>
      {d.compared.length > 0 && (
        <p className="text-xs text-muted-foreground">{t("debug.compare.compared", { names: d.compared.join(", ") })}</p>
      )}
    </div>
  );
}
