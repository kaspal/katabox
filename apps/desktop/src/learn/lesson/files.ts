// Every topic's lesson.json, read from content/learn (tests only).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import type { LessonFile } from "./check";

const ROOT = path.resolve(process.cwd(), "../../content/learn");

export const lessonFile = (subject: string, topic: string): LessonFile =>
  JSON.parse(readFileSync(path.join(ROOT, subject, topic, "lesson.json"), "utf8")) as LessonFile;

export const lessonFiles = (): { subject: string; topic: string; file: LessonFile }[] =>
  readdirSync(ROOT)
    .filter((s) => statSync(path.join(ROOT, s)).isDirectory())
    .flatMap((subject) =>
      readdirSync(path.join(ROOT, subject)).map((topic) => ({ subject, topic, file: lessonFile(subject, topic) })),
    );
