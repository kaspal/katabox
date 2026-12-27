// A Learn topic (ADR 0029, 0052; mockups N3 and N4): the scene with the topic's name and the
// player on it, and the Lesson / Theory / Code / Practice tabs beside it, in resizable panels
// (stacked in very narrow windows). The name opens the topic chooser; the topic list can stay
// open at the side. Lazy-loaded with the engine, the scenes and the tracers.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, getRouteApi } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { GitCompare } from "lucide-react";
import type { JsonValue, LearnTopicView } from "@/bindings";
import { Card } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { ErrorNotice } from "@/components/ErrorNotice";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { isAppError } from "@/lib/errors";
import { useLearnCatalog, useLearnTopic } from "@/lib/queries";
import { useReadingLinks } from "@/lib/reading";
import { MENU_ICONS } from "@/lib/media";
import { useSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { canCompare, comparePartners } from "./engine/compare";
import { playerKeyAction } from "./engine/keys";
import { useMedia, useReducedMotion } from "./engine/media";
import { useLastTopic, useLearnSpeed, useLessons, useViewed, type LessonProgress } from "./engine/progress";
import type { TracerDef } from "./engine/types";
import { usePlayer } from "./engine/usePlayer";
import { useTrace } from "./engine/useTrace";
import { lessonKey } from "./lesson/keys";
import { LessonTab } from "./lesson/LessonTab";
import { stretchesOf } from "./lesson/play";
import { NO_LESSON, NO_STRETCHES, useLesson } from "./lesson/useLesson";
import { CodeTab, type SampleLang } from "./panels/CodeTab";
import { PracticeTab } from "./panels/PracticeTab";
import { TheoryTab } from "./panels/TheoryTab";
import { CompareView } from "./CompareView";
import { CanvasLesson, CanvasStage } from "./canvas/CanvasStage";
import { useCanvasTheme } from "./canvas/useCanvasTheme";
import { useTopicView } from "./canvas/useTopicView";
import { FLOAT } from "./canvas/look";
import { TopicTraits, UseItHere } from "./parts";
import { useTopicStates } from "./states";
import { TopicName } from "./TopicChooser";
import { TopicPicker } from "./TopicPicker";
import type { TopicTab } from "./topicsSearch";
import { TRACERS } from "./tracers";

const route = getRouteApi("/learn/$subject/$topic");
const NARROW = "(max-width: 899px)";

/** `main`: the panel sizes with the topic list open; `two`: without it; `list`: whether it
 * is. It starts closed. */
type Layouts = { main?: Record<string, number>; two?: Record<string, number>; list?: boolean };
const parseLayouts = (v: JsonValue | null): Layouts | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Layouts) : undefined;

export function TopicPage() {
  const { t } = useTranslation();
  const { subject, topic } = route.useParams();
  const catalog = useLearnCatalog();
  const view = useLearnTopic(topic);
  const def = TRACERS[topic];
  const { markViewed } = useViewed();
  const { lessons, ready, reached } = useLessons();
  const { states } = useTopicStates();
  const { tab } = route.useSearch();
  const [last] = useLastTopic();

  const missing =
    (view.isError && isAppError(view.error) && view.error.code === "not_found") ||
    (view.data && (view.data.topic.subject !== subject || !def));
  if (missing) {
    return (
      <section className="flex flex-col items-start gap-3 p-8" data-testid="topic-not-found">
        <h1 className="text-xl font-semibold">{t("learn.topic.not_found")}</h1>
        <p className="text-muted-foreground">{t("learn.topic.not_found_body")}</p>
        <Button asChild variant="outline">
          <Link to="/learn">{t("learn.topic.back")}</Link>
        </Button>
      </section>
    );
  }
  if (view.isError) return <ErrorNotice error={view.error} onRetry={() => void view.refetch()} />;
  if (!view.data || !def || !ready) return null;

  return (
    <TopicView
      key={topic}
      data={view.data}
      def={def}
      titles={Object.fromEntries((catalog.data ?? []).flatMap((s) => s.topics.map((x) => [x.id, x.title])))}
      openOn={tab}
      picker={(onHide) => <TopicPicker subjects={catalog.data ?? []} current={{ subject, topic }} states={states} lessons={lessons} onHide={onHide} />}
      name={(onPin) => (
        <TopicName
          subjects={catalog.data ?? []}
          current={{ subject, topic, title: view.data.topic.title, subjectName: view.data.topic.subject_name }}
          states={states}
          lessons={lessons}
          last={last}
          onPin={onPin}
        />
      )}
      lessonProgress={lessons[topic]}
      onLesson={(step, done) => reached(topic, step, done)}
      onViewed={() => markViewed(topic)}
    />
  );
}

function TopicView({
  data,
  def,
  titles,
  openOn,
  picker,
  name,
  lessonProgress,
  onLesson,
  onViewed,
}: {
  data: LearnTopicView;
  def: TracerDef;
  /** Topic titles by id (compare mode names both topics). */
  titles: Record<string, string>;
  /** The tab asked for in the address. */
  openOn: TopicTab | undefined;
  /** The topic list at the side. */
  picker: (onHide: () => void) => React.ReactNode;
  /** The topic's name, with the chooser and the topics beside it. */
  name: (onPin: (() => void) | undefined) => React.ReactNode;
  /** How far this topic's guided lesson was read. */
  lessonProgress: LessonProgress | undefined;
  onLesson: (step: number, done?: boolean) => void;
  onViewed: () => void;
}) {
  const { t } = useTranslation();
  const { topic, problems } = data;
  const readingLinks = useReadingLinks(topic.id);
  const narrow = useMedia(NARROW);
  const roomForList = !useMedia(MENU_ICONS);
  // The guided lesson, unless it is finished or the topic has none; then Code.
  const stretches = useMemo(() => (topic.lesson ? stretchesOf(topic.lesson, def) : null), [topic.lesson, def]);
  const lesson = stretches ? topic.lesson : null;
  const own = lesson && !lessonProgress?.done ? "lesson" : "code";
  const [tab, openTab] = useState<string>(openOn && (openOn !== "lesson" || lesson) ? openOn : own);
  const [askInput, setAskInput] = useState(false);
  const [lang, setLang] = useState<SampleLang>("python");
  const [layouts, setLayouts] = useSetting<Layouts>("learn.layout", {}, parseLayouts, { mirror: true });
  const layoutTimer = useRef<number | undefined>(undefined);
  const layoutsRef = useRef(layouts);
  layoutsRef.current = layouts;
  const list = roomForList && layouts.list === true;
  const setList = (on: boolean) => setLayouts({ ...layouts, list: on });
  const [speed, setSpeed] = useLearnSpeed();
  const [last, setLast] = useLastTopic();
  const trace = useTrace(def, topic.default_input);
  const [compare, setCompare] = useState<TracerDef | null>(null);
  const compareRef = useRef(compare);
  compareRef.current = compare;
  const partners = comparePartners(def, Object.values(TRACERS), trace.values);
  const theme = useCanvasTheme();
  const [view, setView] = useTopicView(topic.id);

  // Resume where Continue left off, only for the default input.
  const initialStep = last?.topic === topic.id ? last.step : 0;
  const save = useCallback(
    (step: number) =>
      setLast({
        subject: topic.subject,
        topic: topic.id,
        step,
        total: trace.steps.length,
        // The input this step belongs to, for the Learn home's Continue frame (F5).
        ...(trace.values.length <= 256 ? { input: [...trace.values] } : {}),
      }),
    [setLast, topic.subject, topic.id, trace.steps.length, trace.values],
  );
  const player = usePlayer(trace.steps.length, `${topic.id}:${trace.version}`, {
    initialStep,
    speed,
    onFinish: onViewed,
    onSpeed: (s) => setSpeed(s),
    onPause: save,
  });
  const step = trace.steps[player.step];

  // Remember the step when leaving the page.
  const saveRef = useRef(save);
  saveRef.current = save;
  const stepRef = useRef(player.step);
  stepRef.current = player.step;
  useEffect(() => () => saveRef.current(stepRef.current), []);

  // The Lesson tab drives the stage; the full run waits, with its step, input and speed.
  const still = useReducedMotion();
  const learning = lesson !== null && tab === "lesson" && !compare;
  const teacher = useLesson(lesson ?? NO_LESSON, stretches ?? NO_STRETCHES, {
    active: learning,
    start: lessonProgress?.done ? 0 : (lessonProgress?.step ?? 0),
    still,
    speed,
    onStep: onLesson,
    onEnd: () => onLesson((lesson?.steps.length ?? 1) - 1, true),
  });
  const setTab = (next: string) => {
    if (next === "lesson") {
      player.pause();
      setCompare(null);
    }
    openTab(next);
  };
  const lessonRef = useRef({ learning, teacher });
  lessonRef.current = { learning, teacher };

  // Shortcuts while the page is open; focused controls keep their own keys.
  const playerRef = useRef(player);
  playerRef.current = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (compareRef.current) return; // compare mode drives its own player
      const action = playerKeyAction(e);
      const { learning, teacher } = lessonRef.current;
      if (learning) {
        const key = action ? null : lessonKey(e);
        if (!action && !key) return;
        if (key?.kind === "pick" && !teacher.canPick(key.option)) return;
        e.preventDefault();
        if (action) teacher.act(action);
        else if (key?.kind === "pick") teacher.pick(key.option);
        else if (!teacher.asking) teacher.go(teacher.step + 1);
        return;
      }
      if (!action) return;
      e.preventDefault();
      playerRef.current[action]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const asked = useCallback(() => setAskInput(false), []);
  const values = trace.values;
  if (!step) return null;

  const compareButton = canCompare(def, Object.values(TRACERS)) ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={t("learn.topic.compare")} className={FLOATING} data-testid="compare-button">
          <GitCompare aria-hidden className="size-[18px]" />
          <span className="hidden @[46rem]:inline">{t("learn.topic.compare")}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t("learn.compare.pick")}</DropdownMenuLabel>
        {partners.length === 0 && <DropdownMenuItem disabled>{t("learn.compare.none_fit")}</DropdownMenuItem>}
        {partners.map((p) => (
          <DropdownMenuItem
            key={p.id}
            onSelect={() => {
              // Comparing closes the lesson player; its progress stays.
              if (tab === "lesson") openTab("code");
              setCompare(p);
            }}
            data-partner={p.id}
          >
            {titles[p.id] ?? p.id}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* A disabled button cannot show a tooltip; the wrapper can. */}
        <span tabIndex={0} className="rounded-lg">
          <button type="button" disabled aria-label={t("learn.topic.compare")} aria-describedby="compare-none" className={cn(FLOATING, "pointer-events-none text-muted-foreground")}>
            <GitCompare aria-hidden className="size-[18px]" />
            <span className="hidden @[46rem]:inline">{t("learn.topic.compare")}</span>
          </button>
        </span>
      </TooltipTrigger>
      <TooltipContent id="compare-none">{t("learn.compare.none")}</TooltipContent>
    </Tooltip>
  );
  const header = (viewSwitch: React.ReactNode) => (
    <div className="@container px-5 pt-[18px] low:px-3 low:pt-3">
      <div className="flex items-center gap-2">
        {name(roomForList && !list ? () => setList(true) : undefined)}
        <span className="flex-1" />
        {compareButton}
        {viewSwitch}
      </div>
    </div>
  );

  const inputProps = {
    input: topic.input,
    presets: topic.presets,
    values,
    error: trace.error,
    onPreset: trace.applyPreset,
    onCustom: trace.applyCustom,
    onClearError: trace.clearError,
  };
  const look = { theme, view, onView: setView, narrow, header };
  const stage = compare ? (
    <CompareView
      key={compare.id}
      a={def}
      b={compare}
      titles={[topic.title, titles[compare.id] ?? compare.id]}
      initial={trace.values}
      input={topic.input}
      presets={topic.presets}
      speed={speed}
      onSpeed={(s) => setSpeed(s)}
      onExit={() => setCompare(null)}
      {...look}
    />
  ) : learning && stretches ? (
    <CanvasLesson def={def} run={stretches[teacher.step]!.run} player={teacher} still={still} speed={speed} onSpeed={(s) => player.setSpeed(s)} onInput={() => {
        // The lesson brings its own inputs; one of yours is for the full run.
        setAskInput(true);
        setTab("code");
      }} {...look} />
  ) : (
    <CanvasStage def={def} steps={trace.steps} player={player} askInput={askInput} onAsked={asked} {...look} {...inputProps} />
  );

  const tabs = (
    <Tabs value={tab} onValueChange={setTab} className="flex h-full min-h-0 flex-col gap-0">
      <TabsList aria-label={t("learn.tabs.label")} className="w-full flex-none px-3 pt-3.5 pb-3 low:pt-2 low:pb-2">
        {lesson && <PaneTab value="lesson">{t("learn.tabs.lesson")}</PaneTab>}
        <PaneTab value="theory">{t("learn.tabs.theory")}</PaneTab>
        <PaneTab value="code">{t("learn.tabs.code")}</PaneTab>
        <PaneTab value="practice">{t("learn.tabs.practice")}</PaneTab>
      </TabsList>
      {lesson && (
        <TabsContent value="lesson" className="min-h-0 flex-1">
          <LessonTab
            lesson={lesson}
            player={teacher}
            reached={lessonProgress?.done ? lesson.steps.length : (lessonProgress?.step ?? 0)}
            problems={problems}
            onFullRun={() => setTab("code")}
            onQuiz={() => setTab("practice")}
          />
        </TabsContent>
      )}
      <TabsContent value="theory" className="relative min-h-0 flex-1 overflow-auto">
        <TopicTraits topic={topic} className="px-5 pt-1" />
        <TheoryTab theory={topic.theory} />
      </TabsContent>
      <TabsContent value="code" className="relative min-h-0 flex-1 overflow-auto">
        <CodeTab samples={topic.samples} step={step} def={def} lang={lang} onLang={setLang} />
        <UseItHere problems={problems} className="px-4 pb-4" />
      </TabsContent>
      <TabsContent value="practice" className="relative min-h-0 flex-1 overflow-auto">
        <PracticeTab quiz={topic.quiz} problems={problems} reading={readingLinks.data ?? []} topic={topic.id} input={topic.default_input} view={view} />
      </TabsContent>
    </Tabs>
  );

  if (narrow) {
    return (
      <div className="flex flex-col gap-4 p-4" data-testid="learn-narrow">
        {stage}
        <Card className={tab === "lesson" ? "h-[560px]" : undefined}>{tabs}</Card>
      </div>
    );
  }

  return (
    <ResizablePanelGroup
      // Another number of panels is another group; the players live above it and go on.
      key={list ? "main" : "two"}
      orientation="horizontal"
      className="h-full min-h-0"
      defaultLayout={list ? layouts.main : layouts.two}
      onLayoutChanged={(l) => {
        window.clearTimeout(layoutTimer.current);
        layoutTimer.current = window.setTimeout(() => setLayouts({ ...layoutsRef.current, [list ? "main" : "two"]: l }), 400);
      }}
      data-testid="learn-panels"
    >
      {list && (
        <>
          <ResizablePanel id="topics" defaultSize="19" minSize="14">
            <aside className="h-full py-[18px] pl-[18px] low:py-3 low:pl-3">{picker(() => setList(false))}</aside>
          </ResizablePanel>
          <ResizableHandle withHandle aria-label={t("learn.topic.resize")} />
        </>
      )}
      <ResizablePanel id="stage" defaultSize={list ? "51" : "70"} minSize="35">
        {stage}
      </ResizablePanel>
      <ResizableHandle withHandle aria-label={t("learn.topic.resize")} />
      <ResizablePanel id="details" defaultSize="30" minSize="22">
        <aside className="h-full py-[18px] pr-5 low:py-3 low:pr-3">
          <Card as="div" className="h-full overflow-hidden">
            {tabs}
          </Card>
        </aside>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}

const FLOATING = cn("inline-flex h-[46px] flex-none items-center gap-2 rounded-lg px-4 text-sm font-semibold hover:bg-chip low:h-10 low:px-3", FLOAT);

/** Four equal tabs across the card. */
const PaneTab = (p: { value: string; children: React.ReactNode }) => <TabsTrigger {...p} className="h-[42px] min-w-0 flex-auto rounded-lg px-1 text-sm narrow:text-[13px] low:h-9" />;
