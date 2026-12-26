// A step in words: the sentence that names the picture and the hidden text that lists what is
// in it. A canvas says nothing by itself.
import type { TFunction } from "i18next";
import { GROWTH_CLASSES } from "../engine/growth";
import { noteText } from "../engine/notes";
import type { Role, RowLabel, Step, TracerDef } from "../engine/types";

const roleAt = (step: Step, pos: number): Role => step.roles[pos] ?? "idle";

export function roleName(t: TFunction, role: Role, def: Pick<TracerDef, "roleLabels">): string {
  return t(`learn.roles.${def.roleLabels?.[role] ?? role}`);
}

/** One sentence for the scene's `aria-label`. */
export function sceneSummary(t: TFunction, step: Step): string {
  const hidden = new Set(step.hidden ?? []);
  const values = step.items.map((it) => (hidden.has(it.id) ? "_" : it.value)).join(", ");
  const parts: string[] = [];
  if (step.items.length > 0) parts.push(t("learn.stage.summary", { values }));
  if (step.capacity !== undefined) {
    parts.push(t("learn.stage.summary_capacity", { capacity: step.capacity, size: step.items.length }));
  }
  if (step.pegs) {
    const pegs = step.pegs.map((d, k) => `${k + 1}: ${d.join(" ") || "—"}`).join("; ");
    parts.push(t("learn.stage.summary_pegs", { pegs }));
  }
  if (step.bits) {
    parts.push(t("learn.stage.summary_bits", { rows: step.bits.map((b) => `${b.label} = ${b.value}`).join("; ") }));
  }
  if (step.chart) parts.push(t("learn.stage.summary_growth", { count: step.chart.shown, n: step.chart.n }));
  if (step.list) {
    parts.push(t("learn.stage.summary_list", { values: step.list.nodes.map((n) => n.value).join(" → ") || "—" }));
  }
  if (step.slots) {
    const values = step.slots.cells.map((c) => (c ? c.value : "_")).join(", ") || "—";
    parts.push(t("learn.stage.fallback_row", { label: t(`learn.stage.rows.${step.slots.label}`), values }) + ".");
  }
  if (step.forest?.length) {
    const nodes = step.forest
      .map((n) => {
        const parent = n.parent === null ? null : step.forest!.find((p) => p.id === n.parent);
        return parent ? `${n.text} (${parent.text})` : n.text;
      })
      .join(", ");
    parts.push(t("learn.stage.summary_tree", { nodes }));
  }
  if (step.hash) {
    const buckets = step.hash.buckets.map((b, k) => `${k}: ${b.map((it) => (it.value === -2 ? "✕" : it.value)).join(" ") || "—"}`).join("; ");
    parts.push(t("learn.stage.summary_hash", { buckets }));
  }
  if (step.relations) {
    const show = (r: { label: string; rows: { cells: readonly (number | string | null)[] }[] }) =>
      `${t(`learn.stage.rows.${r.label as RowLabel}`)}: ${r.rows.map((row) => `(${row.cells.map((c) => (c === null ? "NULL" : c)).join(", ")})`).join(" ") || "—"}`;
    parts.push(t("learn.stage.summary_relations", { tables: step.relations.tables.map(show).join("; "), result: show(step.relations.result) }));
  }
  if (step.graph) {
    const g = step.graph;
    const nodes = g.nodes.map((v) => (v.note ? `${v.id} (${noteText(t, v.note)})` : String(v.id))).join(", ");
    const edges = g.edges.map((e) => `${e.u}${g.directed ? "→" : "–"}${e.v}${g.weighted ? ` (${e.label ?? e.w})` : ""}`).join(", ") || "—";
    parts.push(t("learn.stage.summary_graph", { n: g.n, nodes, edges }));
  }
  if (step.grid) {
    const g = step.grid;
    const map = Array.from({ length: g.rows }, (_, r) =>
      Array.from({ length: g.cols }, (_, c) => {
        const k = r * g.cols + c;
        const v = g.cells[k]!;
        if (g.start && g.start[0] === r && g.start[1] === c) return "S";
        if (g.goal && g.goal[0] === r && g.goal[1] === c) return "G";
        return v === 1 ? "#" : g.path.includes(k) ? "*" : v >= 2 ? String(v) : ".";
      }).join(""),
    ).join(" / ");
    parts.push(t("learn.stage.summary_grid", { rows: g.rows, cols: g.cols, map }));
  }
  if (step.dp) {
    const d = step.dp;
    const rows = d.cells
      .map((row, r) => `${d.rowLabels?.[r] ?? ""}${d.rowLabels ? ": " : ""}${row.map((v) => (v === null ? "_" : v >= 1e6 ? "∞" : v)).join(" ")}`)
      .join("; ");
    parts.push(t("learn.stage.fallback_row", { label: t(`learn.stage.rows.${d.label}`), values: rows }) + ".");
  }
  if (step.timeline) {
    const bars = step.timeline.bars.map((b) => `${b.start}–${b.end}`).join(", ") || "—";
    const output = (step.timeline.output ?? []).map((b) => `${b.start}–${b.end}`).join(", ") || "—";
    parts.push(t("learn.stage.summary_timeline", { bars, output }));
  }
  if (step.board) {
    const b = step.board;
    const cells = Array.from({ length: b.rows }, (_, r) => b.cells.slice(r * b.cols, (r + 1) * b.cols).map((c) => c || ".").join("")).join(" / ");
    parts.push(t("learn.stage.summary_board", { rows: b.rows, cols: b.cols, cells }));
  }
  if (step.strings) {
    const rows = step.strings.rows.map((row) => `${t(`learn.stage.rows.${row.label}`)}: ${row.cells.map((c) => (c === null ? "_" : c)).join(row.kind === "letters" ? "" : " ")}`).join("; ");
    parts.push(t("learn.stage.summary_strings", { rows }));
  }
  if (step.decision) {
    const line = step.decision.current == null ? null : step.decision.lines[step.decision.current];
    if (line) parts.push(t("learn.stage.fallback_row", { label: t("learn.stage.rows.decisions"), values: line.text }) + ".");
  }
  if (step.plane) {
    const points = step.plane.points.map((p) => `${p.label ?? p.id} (${p.x}, ${p.y})`).join(", ");
    parts.push(t("learn.stage.summary_plane", { points }));
  }
  if (step.bitArray) parts.push(t("learn.stage.summary_bits_array", { bits: step.bitArray.bits.join("") }));
  if (step.table) {
    const rows = step.table.rows.map((r) => `${r.key}: ${r.value}`).join(", ") || "—";
    parts.push(t("learn.stage.fallback_row", { label: t(`learn.stage.rows.${step.table.label}`), values: rows }) + ".");
  }
  if (step.stack?.length) parts.push(t("learn.stage.summary_stack", { top: step.stack[step.stack.length - 1]!.text }));
  const at = (role: Role) =>
    Object.entries(step.roles)
      .filter(([, r]) => r === role)
      .map(([p]) => Number(p));
  const compared = at("compare");
  if (compared.length) parts.push(t("learn.stage.summary_compare", { positions: compared.join(", ") }));
  const moving = at("swap");
  if (moving.length) parts.push(t("learn.stage.summary_move", { positions: moving.join(", ") }));
  const pivot = at("pivot")[0];
  if (pivot !== undefined) {
    parts.push(t("learn.stage.summary_pivot", { value: step.items[pivot]!.value, at: pivot }));
  }
  if (step.lifted !== null) {
    parts.push(t("learn.stage.summary_key", { value: step.items[step.lifted]!.value, at: step.lifted }));
  }
  if (step.range) parts.push(t("learn.stage.summary_range", { lo: step.range[0], hi: step.range[1] }));
  if (parts.length === 0) parts.push(t("learn.stage.summary_empty"));
  return parts.join(" ");
}

/** The scene as text, for screen readers (visually hidden). */
export function SceneFallback({
  t,
  step,
  def,
}: {
  t: TFunction;
  step: Step;
  def: Pick<TracerDef, "roleLabels">;
}) {
  const list = (xs: readonly { value: number }[]) => xs.map((x) => x.value).join(", ");
  return (
    <div className="sr-only" data-testid="scene-fallback">
      {step.items.length > 0 && (
        <>
          <p>{t("learn.stage.fallback")}</p>
          <ol>
            {step.items.map((it, p) => (
              <li key={it.id}>
                {t("learn.stage.fallback_item", {
                  at: p,
                  value: it.value,
                  role: roleName(t, roleAt(step, p), def),
                })}
              </li>
            ))}
          </ol>
        </>
      )}
      {step.aux && (
        <p>
          {t("learn.stage.fallback_row", {
            label: t(`learn.stage.rows.${step.aux.label}`),
            values: step.aux.cells.map((c) => (c ? c.value : "_")).join(", "),
          })}
        </p>
      )}
      {step.buckets && (
        <ul>
          {step.buckets.map((b) => (
            <li key={b.label}>{t("learn.stage.fallback_bucket", { label: b.label, values: list(b.items) || "—" })}</li>
          ))}
        </ul>
      )}
      {step.pegs && (
        <ul>
          {step.pegs.map((disks, k) => (
            <li key={k}>{t("learn.stage.fallback_peg", { peg: k + 1, disks: disks.join(", ") || "—" })}</li>
          ))}
        </ul>
      )}
      {step.bits && (
        <ul>
          {step.bits.map((b, k) => (
            <li key={k}>
              {t("learn.stage.fallback_bits", { label: b.label, value: b.value, bits: b.value.toString(2).padStart(8, "0") })}
            </li>
          ))}
        </ul>
      )}
      {step.chart && (
        <ul>
          {GROWTH_CLASSES.slice(0, step.chart.shown).map((g) => (
            <li key={g.label}>
              {t("learn.stage.fallback_growth", { label: g.label, count: g.f(step.chart!.n), n: step.chart!.n })}
            </li>
          ))}
        </ul>
      )}
      {step.stack && (
        <p>
          {t("learn.stage.fallback_stack", {
            entries: [...step.stack].reverse().map((e) => e.text).join("; ") || "—",
          })}
        </p>
      )}
    </div>
  );
}
