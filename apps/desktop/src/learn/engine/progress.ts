// Learn progress in user.db settings (ADR 0029): `learn.viewed` (topic ids whose animation
// was watched to the end by playing or stepping), `learn.watched_on` (the day it was), `learn.last` (for Continue) and
// `learn.speed`, and the guided lessons' `learn.lessons` (ADR 0050). viewed, days, last and lessons
// travel with an export; speed and layout stay home.
import { useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import type { JsonValue } from "@/bindings";
import { api } from "@/lib/api";
import { localToday } from "@/lib/today";
import { settingKey, useSetting } from "@/lib/settings";
import { isSpeed, type Speed } from "./usePlayer";

/** Where Continue resumes. `input` is the input the step belongs to (F5), so the Learn home
 * can show that exact frame; older saves have none. */
export type LastTopic = { subject: string; topic: string; step: number; total: number; input?: number[] };

/** Inputs longer than this are not kept with `learn.last` (the frame then uses the default). */
const MAX_LAST_INPUT = 256;

const MAX_VIEWED = 500;

export const parseViewed = (v: JsonValue | null): string[] | undefined =>
  Array.isArray(v) && v.every((x) => typeof x === "string") ? (v as string[]).slice(0, MAX_VIEWED) : undefined;

export const parseLast = (v: JsonValue | null): LastTopic | undefined => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  const o = v as Record<string, JsonValue>;
  const nat = (x: JsonValue | undefined) => typeof x === "number" && Number.isInteger(x) && x >= 0;
  if (!(typeof o.subject === "string" && typeof o.topic === "string" && nat(o.step) && nat(o.total))) return undefined;
  const last: LastTopic = { subject: o.subject, topic: o.topic, step: o.step as number, total: o.total as number };
  const input = o.input;
  if (Array.isArray(input) && input.length <= MAX_LAST_INPUT && input.every((x) => typeof x === "number" && Number.isFinite(x))) {
    last.input = input as number[];
  }
  return last;
};

export const parseSpeed = (v: JsonValue | null): Speed | undefined => (isSpeed(v) ? v : undefined);

/** The day each topic was watched, saved since ADR 0052; earlier ones have no day, and none
 * is made up. */
export type WatchedOn = Record<string, string>;
export const parseWatchedOn = (v: JsonValue | null): WatchedOn | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string" && /^\d{4}-\d{2}-\d{2}$/.test(e[1])))
    : undefined;

export function useViewed() {
  const [viewed, setViewed] = useSetting<string[]>("learn.viewed", [], parseViewed);
  const [days, setDays] = useSetting<WatchedOn>("learn.watched_on", {}, parseWatchedOn);
  const markViewed = useCallback(
    (topic: string) => {
      if (viewed.includes(topic)) return;
      setViewed([...viewed, topic]);
      if (!days[topic]) setDays({ ...days, [topic]: localToday() });
    },
    [viewed, setViewed, days, setDays],
  );
  return { viewed, markViewed };
}

export function useLastTopic() {
  return useSetting<LastTopic | null>("learn.last", null, (v) => parseLast(v) ?? null);
}

export function useLearnSpeed() {
  return useSetting<Speed>("learn.speed", 1, parseSpeed);
}

/** How far a guided lesson was read: the farthest step (from 0), and whether it was finished.
 * Finishing one never counts the topic as viewed (ADR 0029 keeps that rule). */
export type LessonProgress = { step: number; done: boolean };
export type Lessons = Record<string, LessonProgress>;
const LESSONS_KEY = "learn.lessons";
/** Lessons have at most 8 steps; kb-store checks an import with the same limit. */
const LAST_LESSON_STEP = 7;

export const parseLessons = (v: JsonValue | null): Lessons | undefined => {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return undefined;
  const out: Lessons = {};
  for (const [topic, p] of Object.entries(v)) {
    if (typeof p !== "object" || p === null || Array.isArray(p)) continue;
    const { step, done } = p as Record<string, JsonValue>;
    if (typeof step !== "number" || !Number.isInteger(step) || step < 0 || step > LAST_LESSON_STEP) continue;
    if (typeof done === "boolean") out[topic] = { step, done };
  }
  return out;
};

export function useLessons() {
  const [lessons, setLessons] = useSetting<Lessons>(LESSONS_KEY, {}, parseLessons);
  // The page decides which tab to open from this, so it waits for the answer.
  const { isPending } = useQuery({ queryKey: settingKey(LESSONS_KEY), queryFn: () => api.getSetting(LESSONS_KEY), staleTime: Infinity });
  const reached = useCallback(
    (topic: string, step: number, done = false) => {
      const old = lessons[topic];
      const next = { step: Math.max(step, old?.step ?? 0), done: done || (old?.done ?? false) };
      if (!old || old.step !== next.step || old.done !== next.done) setLessons({ ...lessons, [topic]: next });
    },
    [lessons, setLessons],
  );
  return { lessons, ready: !isPending, reached };
}
