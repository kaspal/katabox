// Which colour a role gets. One table for all topics, with the few scenes where a colour
// has a meaning of its own (a red-black tree, a map being explored).
import type { Role, TracerDef } from "../engine/types";
import type { Family } from "@katabox/stage/canvas";
import type { Piece } from "@katabox/stage/canvas";
import { ROLE_FAMILY } from "./common";

const BY_TOPIC: Record<string, Partial<Record<Role, Family>>> = {
  "towers-of-hanoi": { swap: "orange" },
  // The turn that is dropped: a line, and lines have no red.
  "convex-hull": { swap: "orange" },
  "red-black-insert": { idle: "slate", pivot: "red", sorted: "slate" },
};
/** A filled table is quiet blue, so the current cell and the ones it reads stand out. */
const TABLE: Partial<Record<Role, Family>> = { sorted: "blue", swap: "green" };
const GRID: Partial<Record<Role, Family>> = { sorted: "blue", swap: "green", key: "yellow", compare: "orange", pivot: "violet" };

export function familyOf(def: Pick<TracerDef, "id" | "scene">, role: Role): Family {
  return BY_TOPIC[def.id]?.[role] ?? (def.scene === "grid" ? GRID[role] : def.scene === "dp" ? TABLE[role] : undefined) ?? ROLE_FAMILY[role];
}
export const paint = (def: Pick<TracerDef, "id" | "scene">, role: Role | undefined): Pick<Piece, "f" | "dim"> => ({ f: familyOf(def, role ?? "idle"), dim: role === "out" ? 1 : 0 });
