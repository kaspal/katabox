// What the Colours button lists: the topic's roles in the colours its scene really uses, plus
// the few looks a scene adds of its own. `legend.test.ts` compares it with what is drawn.
import type { Role, TracerDef } from "../engine/types";
import type { Family } from "@katabox/stage/canvas";
import { familyOf } from "./families";

export type LegendEntry = {
  /** `learn.roles.<name>` */
  name: string;
  family: Family;
  faded?: boolean;
  raised?: boolean;
};

/** Looks beyond the tracer's roles, and the role each one follows. */
const EXTRA: Record<string, readonly [after: Role, entry: LegendEntry][]> = {
  "quick-sort": [["pivot", { name: "smaller_than_pivot", family: "blue" }]],
  "red-black-insert": [["idle", { name: "just_changed", family: "green" }]],
  "tree-traversals": [["key", { name: "written", family: "red" }]],
};
const WALL: LegendEntry = { name: "wall", family: "slate" };
/** Roles of the tracer that its scene never shows. */
const HIDDEN: Record<string, readonly Role[]> = { "bubble-sort": ["out"], "selection-sort": ["out"] };
/** Roles drawn above the row as well. */
const RAISED: Record<string, readonly Role[]> = { "quick-sort": ["swap"] };

export function legendOf(def: Pick<TracerDef, "id" | "scene" | "legend" | "roleLabels">): LegendEntry[] {
  const roles = def.legend.filter((role) => !HIDDEN[def.id]?.includes(role));
  return [...roles.flatMap((role): LegendEntry[] => [
    { name: def.roleLabels?.[role] ?? role, family: familyOf(def, role), ...(role === "out" ? { faded: true } : {}), ...(RAISED[def.id]?.includes(role) ? { raised: true } : {}) },
    ...(EXTRA[def.id] ?? []).filter(([after]) => after === role).map(([, e]) => e),
  ]), ...(def.scene === "grid" ? [WALL] : [])];
}

/** Colours a scene explains by itself, with a label on the pieces. */
export const UNLISTED: Record<string, readonly Family[]> = {};
