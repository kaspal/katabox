// The stage's 2D vocabulary for Learn scenes (ADR 0042, K-D3): rounded tiles with an ink
// outline and a hard drop in the family's side shade (the stage `cell2` / `node2` look),
// pointer tags, and the role → family mapping. Colours come only from the stage theme
// bridge: the `--fam-*`, `--ol` and `--on-fam` tokens in styles/tokens.css, which a test keeps
// equal to packages/stage's THEMES, so the contrast test covers every colour drawn here.
// Roles still differ by outline (dashed while compared), lift and legend label, never by
// colour alone.
// Tiles are the stage's `tile2`, drawn as ordinary React elements by the stage's React
// adapter (`toReact`), so scenes keep their keyed motion and colour transitions (B3).
import type { CSSProperties, ReactNode } from "react";
import { FAMILIES, tile2, tileDrop, type Family, type Theme } from "@katabox/stage";
import { toReact } from "@katabox/stage/react";
import type { Role } from "../engine/types";

/** Each role's family: work still to look at is blue, the compared item orange, a move red,
 * found / placed green, the pivot violet, a lifted key yellow, ruled out sand (faded). */
export const ROLE_FAMILY: Record<Role, Family> = {
  idle: "blue",
  out: "sand",
  pivot: "violet",
  compare: "orange",
  swap: "red",
  sorted: "green",
  key: "yellow",
};

export type Shade = "top" | "base" | "side" | "mark";
export const fam = (f: Family, shade: Shade) => `var(--fam-${f}-${shade})`;
export const roleFam = (role: Role, shade: Shade) => fam(ROLE_FAMILY[role], shade);

/** The stage theme as CSS variables: hand it to stage drawing functions so their output
 * follows the app theme (Paper, Ink, Blueprint) without a re-render. */
export const BRIDGE_THEME: Theme = {
  id: "paper",
  dark: false,
  ink: "var(--ol)",
  floor: "var(--panel2)",
  grid: "var(--border)",
  shadow: "rgba(0,0,0,.12)",
  text: "var(--on-fam)",
  hi: "rgba(255,255,255,.45)",
  card: "var(--card)",
  warn: "var(--warn)",
  fam: Object.fromEntries(FAMILIES.map((f) => [f, [fam(f, "top"), fam(f, "base"), fam(f, "side")]])) as unknown as Theme["fam"],
  pkt: { req: fam("orange", "side"), res: "var(--ok)", trace: fam("violet", "side"), bad: "var(--bad)", info: "var(--primary)" },
};

/** Lift of the compared item, in px (the stage lifts the tile being compared). */
export const COMPARE_LIFT = 6;
export const liftOf = (role: Role) => (role === "compare" ? COMPARE_LIFT : 0);

/** The drop under a tile: about a tenth of its size, 2–5 px (the stage's `tileDrop`). */
export const dropOf = tileDrop;

/**
 * A stage tile at (x, y) of `w` × `h`: the drop (a path, so the face stays the tile's first
 * `rect`), then the face in the family's base (or top) shade with the ink outline.
 * `dash` dashes the outline (compared items); `dim` fades it (ruled out).
 */
export function Tile({
  x = 0,
  y = 0,
  w,
  h,
  family,
  shade = "base",
  rx,
  dash,
  dim,
  strong,
  style,
  children,
}: {
  x?: number;
  y?: number;
  w: number;
  h: number;
  family: Family;
  shade?: "top" | "base";
  rx?: number;
  dash?: string;
  dim?: boolean;
  /** A heavier outline (the active item). */
  strong?: boolean;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  // Paint goes into `style` (CSS colour transitions, `var(--fam-*)` tokens), as before.
  return toReact(tile2(BRIDGE_THEME, x, y, { fam: family, w, h, rx, shade, dash, dim, strong }), {
    paintAsStyle: true,
    style: style?.transition ? { transition: style.transition } : undefined,
    children,
  });
}

/** Text drawn on a tile (≥ 4.5:1 on every family's top and base: `--on-fam`). */
export function TileText({
  x,
  y,
  size,
  children,
  bold = true,
}: {
  x: number;
  y: number;
  size: number;
  children: ReactNode;
  bold?: boolean;
}) {
  return (
    <text x={x} y={y} textAnchor="middle" className="font-mono" style={{ fill: "var(--on-fam)", fontSize: size, fontWeight: bold ? 800 : 600 }}>
      {children}
    </text>
  );
}

/** A small legend chip swatch: the role's tile in miniature, dashed when compared. */
export function RoleSwatch({ role, size = 12 }: { role: Role; size?: number }) {
  return (
    <svg aria-hidden width={size} height={size + 2} viewBox={`0 0 ${size} ${size + 2}`} className="flex-none">
      <Tile
        x={1}
        y={1}
        w={size - 2}
        h={size - 2}
        rx={3}
        family={ROLE_FAMILY[role]}
        dash={role === "compare" ? "3 2" : undefined}
        dim={role === "out"}
      />
    </svg>
  );
}
