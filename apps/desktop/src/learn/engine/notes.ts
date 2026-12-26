// Notes under nodes. A note is plain text ("3", "[0-3]") or, when it holds a word, a key of
// `learn.stage.notes` written "@key" or, with one number, "@key:3".
import type { TFunction } from "i18next";
import type { NoteKey } from "./types";

export function noteText(t: TFunction, note: string): string {
  if (!note.startsWith("@")) return note;
  const [key, num] = note.slice(1).split(":");
  return t(`learn.stage.notes.${key as NoteKey}`, { num });
}
