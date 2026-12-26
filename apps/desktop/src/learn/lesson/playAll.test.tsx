// Every guided lesson played to its end through the real tab and the stage its scene is drawn
// on (the new one where it has poses, ADR 0049), in both content languages (ADR 0050): the timer runs each stretch, the question is answered, the last step
// finishes.
import { useMemo } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { initI18n } from "@/i18n";
import { useFakeApi } from "@/test/mockApi";
import { useFakeCanvas } from "@/test/fakeCanvas";
import { CanvasLesson } from "../canvas/CanvasStage";
import { hasPoses } from "../poses";
import { LessonStage } from "../Stage";
import { TRACERS } from "../tracers";
import { localize, type ContentLang } from "./check";
import { lessonFiles } from "./files";
import { LessonTab } from "./LessonTab";
import { stretchesOf } from "./play";
import { useLesson } from "./useLesson";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);
initI18n("en");

const LESSONS = lessonFiles().flatMap(({ topic, file }) => (["en", "es"] as const).map((lang) => ({ topic, file, lang })));

function Lesson({ topic, file, lang, onEnd }: (typeof LESSONS)[number] & { lang: ContentLang; onEnd: () => void }) {
  const def = TRACERS[topic]!;
  const lesson = useMemo(() => localize(file, lang), [file, lang]);
  const stretches = useMemo(() => stretchesOf(lesson, def)!, [lesson, def]);
  const player = useLesson(lesson, stretches, { active: true, start: 0, still: false, speed: 4, onStep: () => {}, onEnd });
  return (
    <>
      {hasPoses(def) ? (
        <CanvasLesson def={def} run={stretches[player.step]!.run} player={player} still={false} theme="paper" view="iso" onView={() => {}} narrow={false} />
      ) : (
        <LessonStage def={def} run={stretches[player.step]!.run} player={player} still={false} maxValue={99} />
      )}
      <LessonTab lesson={lesson} player={player} onFullRun={() => {}} onQuiz={() => {}} />
    </>
  );
}

describe("every lesson plays to its end", () => {
  useFakeApi();
  useFakeCanvas();
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it.each(LESSONS)("$topic ($lang)", (l) => {
    const onEnd = vi.fn();
    const steps = localize(l.file, l.lang).steps;
    const stretches = stretchesOf({ steps }, TRACERS[l.topic]!)!;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Lesson {...l} onEnd={onEnd} />
      </QueryClientProvider>,
    );
    const frame = () => Number(screen.getByTestId(hasPoses(TRACERS[l.topic]!) ? "canvas-lesson" : "lesson-stage").dataset.frame);
    steps.forEach((s, k) => {
      expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(s.title);
      if (k < steps.length - 1) expect(onEnd).not.toHaveBeenCalled();
      const { frames, before } = stretches[k]!;
      if (s.question) {
        expect(frame()).toBe(before);
        fireEvent.click(screen.getByRole("button", { name: s.question.options[s.question.answer]! }));
      }
      expect(frame()).toBe(frames[0]);
      for (let at = 1; at < frames.length; at++) act(() => void vi.advanceTimersByTime(700));
      expect(frame()).toBe(frames.at(-1));
      if (k < steps.length - 1) fireEvent.click(screen.getByTestId("lesson-next"));
    });
    expect(onEnd).toHaveBeenCalled();
  });
});
