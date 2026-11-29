// Bits, "switches and towers" (Stage K6, screen 8c): each number is a row of switches, one per
// place value (on = a raised tile that says 1, off = a flat outline that says 0); above them
// a row of place-value towers drawn to scale, each twice the one to its right, standing for
// the row being worked out (the result row when there is one, else x). AND / OR / XOR,
// shifts and the x &= x − 1 loop raise and knock down towers. It reads the bit-manipulation
// tracer's existing snapshot (`bits` rows) only; the digit, not the colour, carries each bit.
import { useTranslation } from "react-i18next";
import type { BitRow } from "../engine/types";
import { SceneFallback, sceneSummary, useWidth, type SceneProps } from "./common";
import { fam } from "../stage/tiles";

export const BITS = 9; // shifting an 8-bit value left needs a ninth place
const TOWER_H = 96;
const ROW_H = 40;

/** The row the towers stand for: the result row (it has a role), else the first. */
export function focusRow(rows: readonly BitRow[]): BitRow | undefined {
  return [...rows].reverse().find((r) => r.role && r.role !== "idle") ?? rows[0];
}

/** A tower's height to scale (each place twice the next), at least a visible sliver. */
export const towerHeight = (k: number) => Math.max(3, (TOWER_H * 2 ** k) / 2 ** (BITS - 1));

const rowFamily = (row: BitRow, r: number) => (row.role && row.role !== "idle" ? "green" : r === 0 ? "yellow" : "blue");

export function BitSwitchesScene({ step, def }: SceneProps) {
  const { t } = useTranslation();
  const [ref, width] = useWidth<HTMLDivElement>();
  const rows = step.bits ?? [];
  const labelW = 96;
  const valueW = 70;
  const col = Math.max(22, Math.min(48, (width - labelW - valueW) / BITS));
  const cell = col - 8;
  const left = labelW;
  const towersTop = 8;
  const placeY = towersTop + TOWER_H + 16;
  const rowsTop = placeY + 14;
  const height = rowsTop + Math.max(2, rows.length) * ROW_H + 6;
  const focus = focusRow(rows);
  const x = (k: number) => left + (BITS - 1 - k) * col; // place 2^k's column
  return (
    <div ref={ref} className="relative w-full" data-testid="bits-scene">
      <svg role="img" aria-label={sceneSummary(t, step)} width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="block overflow-visible">
        {/* Towers for the focus row, to scale. */}
        <line x1={left - 4} x2={left + BITS * col} y1={towersTop + TOWER_H} y2={towersTop + TOWER_H} stroke="var(--border)" strokeWidth={1.5} />
        {focus &&
          Array.from({ length: BITS }, (_, k) => {
            const on = (focus.value >> k) & 1;
            if (!on) return null;
            const h = towerHeight(k);
            return (
              <g key={k} data-tower={k}>
                <rect x={x(k) + 4} y={towersTop + TOWER_H - h + 3} width={cell} height={h} rx={Math.min(4, h / 2)} style={{ fill: fam("green", "side") }} />
                <rect x={x(k) + 4} y={towersTop + TOWER_H - h} width={cell} height={h} rx={Math.min(4, h / 2)} style={{ fill: fam("green", "base"), stroke: "var(--ol)" }} strokeWidth={1.5} />
              </g>
            );
          })}
        {focus && (
          <g data-testid="tower-total">
            <rect x={left + BITS * col + 8} y={towersTop + TOWER_H - 22} width={valueW - 12} height={22} rx={7} style={{ fill: fam("green", "base"), stroke: "var(--ol)" }} strokeWidth={1.5} />
            <text x={left + BITS * col + 8 + (valueW - 12) / 2} y={towersTop + TOWER_H - 7} textAnchor="middle" className="fill-on-fam font-mono text-xs font-extrabold">
              = {focus.value}
            </text>
          </g>
        )}
        {Array.from({ length: BITS }, (_, k) => (
          <text key={k} x={x(k) + col / 2} y={placeY} textAnchor="middle" aria-hidden className="fill-muted-foreground font-mono text-[10px]">
            {2 ** k}
          </text>
        ))}
        {rows.map((row, r) => {
          const y = rowsTop + r * ROW_H;
          const f = rowFamily(row, r);
          return (
            <g key={`${r}:${row.label}`} data-row={row.label} data-value={row.value} data-role={row.role ?? "idle"}>
              <text x={left - 12} y={y + cell / 2 + 5} textAnchor="end" className="fill-foreground font-mono text-sm font-semibold">
                {row.label}
              </text>
              {Array.from({ length: BITS }, (_, k) => {
                const bit = (row.value >> k) & 1;
                return (
                  <g key={k} data-bit={bit}>
                    {bit === 1 && <rect x={x(k) + 4} y={y + 3} width={cell} height={cell} rx={6} style={{ fill: fam(f, "side") }} />}
                    <rect
                      x={x(k) + 4}
                      y={y - (bit ? 1 : 0)}
                      width={cell}
                      height={cell}
                      rx={6}
                      style={bit ? { fill: fam(f, "base"), stroke: "var(--ol)" } : { fill: "var(--chip)", stroke: "var(--border)" }}
                      strokeWidth={bit ? 1.8 : 1.2}
                    />
                    <text
                      x={x(k) + 4 + cell / 2}
                      y={y + cell / 2 + 4}
                      textAnchor="middle"
                      className={bit ? "fill-on-fam font-mono text-xs font-extrabold" : "fill-muted-foreground font-mono text-xs"}
                    >
                      {bit}
                    </text>
                  </g>
                );
              })}
              <text x={left + BITS * col + 12} y={y + cell / 2 + 5} className="fill-foreground font-mono text-sm font-bold">
                {row.value}
              </text>
            </g>
          );
        })}
      </svg>
      <SceneFallback t={t} step={step} def={def} />
    </div>
  );
}
