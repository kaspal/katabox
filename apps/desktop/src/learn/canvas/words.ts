// The words a scene prints on the canvas, from i18next (the builders only know `Words`).
import type { TFunction } from "i18next";
import { noteText } from "../engine/notes";
import type { TracerDef } from "../engine/types";
import type { Words } from "../poses";
import { roleName } from "../scenes/common";

export function wordsOf(t: TFunction, def: Pick<TracerDef, "id" | "roleLabels">): Words {
  const stage = (key: string, params?: Record<string, string | number>) => t(`learn.stage.${key}` as "learn.title", params ?? {});
  return {
    row: (label) => {
      const name = stage(`rows.${label}`);
      // The strip under the trees is narrow: its name leaves the remark in brackets out.
      return def.id === "huffman-coding" && label === "trees_by_weight" ? name.replace(/ \(.*/, "") : name;
    },
    // On a node or a cell "here now" says more than "current value"; the other two are
    // shorter or truer than the legend's name when they stand on one node.
    role: (role) => {
      const label = def.roleLabels?.[role];
      if (def.id === "lca-binary-lifting" && role === "compare") return stage("callout.halfway");
      if (def.id === "aho-corasick" && label === "match") return stage("callout.word");
      return label === "current" ? stage("callout.here") : roleName(t, role, def);
    },
    note: (text) => noteText(t, text),
    stage,
  };
}
