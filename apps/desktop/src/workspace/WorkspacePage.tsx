// The workspace (ADR 0013): problem pane | editor over tests/results. Loaded lazily, so
// CodeMirror, KaTeX and Markdown stay out of the library route.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  Play,
  RotateCcw,
  Send,
} from "lucide-react";
import type { PanelImperativeHandle } from "react-resizable-panels";
import type { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { formatDocument } from "@codemirror/lsp-client";
import type { JsonValue, Language } from "@/bindings";
import { Button } from "@/components/ui/button";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ErrorNotice } from "@/components/ErrorNotice";
import { PlacementBanner } from "@/onboarding/PlacementBanner";
import { Tour } from "@/onboarding/Tour";
import { InstallDialog } from "@/languages/InstallDialog";
import { DifficultyLabel, FixLabel, ModeLabel, PackLabel } from "@/components/Semantic";
import { api } from "@/lib/api";
import { isAppError } from "@/lib/errors";
import { useFocusMode } from "@/lib/focus";
import { FocusTimer } from "@/practice/focus";
import { useReviewActions, useReviewState } from "@/lib/practice";
import { useInterviewActive, useSolvedLanguages } from "@/lib/modes";
import { InterviewTimer } from "@/practice/interview";
import { KataBar } from "@/practice/kata";
import { ReflectionCard, SavedReflection } from "@/practice/journal";
import { useSnippets } from "@/practice/snippets";
import { setActiveEditor } from "@/lib/editorBridge";
import { FollowupBanner, FollowupTabs } from "@/workspace/Followups";
import { FixBanner } from "@/workspace/FixBanner";
import { StressPanel } from "@/workspace/results/Stress";
import { snippetCompletion } from "@/workspace/editor/snippets";
import { useKataState } from "@/lib/kata";
import { CompareView, SolveInMenu } from "@/practice/crossLanguage";
import { useAppInfo, useProblem } from "@/lib/queries";
import { AddToListMenu, formatDay } from "@/practice/shared";
import { JUDGE_LANGUAGES, parseLanguage, useEditorPrefs, useSetting } from "@/lib/settings";
import { CodeEditor, type EditorStatus } from "@/workspace/editor/CodeEditor";
import { EditorStatusBar } from "@/workspace/editor/lsp/EditorStatusBar";
import { phpBasicCompletion } from "@/workspace/editor/phpCompletions";
import { useLanguageServer } from "@/workspace/editor/lsp/useLanguageServer";
import { useComplexity, useEditorSession, useJudge } from "@/workspace/hooks";
import { ProblemPane } from "@/workspace/problem/ProblemPane";
import { TutorPanel, type TutorContext } from "@/tutor/TutorPanel";
import { EditorialAsk } from "@/tutor/EditorialAsk";
import type { TutorDebug } from "@/tutor/ExplainAnswer";
import { revealLines, tutorLinesExtension } from "@/tutor/lines";
import { InterviewerPanel } from "@/tutor/InterviewerPanel";
import { useAiInterview } from "@/lib/queries";
import type { LineRange } from "@/bindings";
import { ComplexityPanel } from "@/workspace/results/ComplexityPanel";
import { ScriptModeToggle, useScriptMode } from "@/workspace/editor/ScriptMode";
import { ResultsPane, type ResultsTab } from "@/workspace/results/ResultsPane";
import { DebugPanel } from "@/workspace/debug/DebugPanel";
import { VisualizeBottom } from "@/workspace/debug/visualize/VisualizeBottom";
import { WideView } from "@/workspace/debug/visualize/WideView";
import { WIDE_QUERY, WideContext, type Wide } from "@/workspace/debug/wide";
import { useMedia } from "@/learn/engine/media";
import { cn } from "@/lib/utils";
import { entryLine } from "@/workspace/debug/entry";
import { compareWithReference } from "@/workspace/debug/visualize/compare";
import { traceSideBySide } from "@/workspace/debug/visualize/sideTrace";
import { DebugCaseContext, type DebugCase } from "@/workspace/debug/context";
import { ShrinkContext, type ShrinkCase } from "@/workspace/results/Shrink";
import { useDebugLanguages, useDebugger } from "@/workspace/debug/useDebugger";
import { debugExtension } from "@/workspace/editor/debug";
import type { CustomInput } from "@/lib/api";
import { parseSignature, validateCustom, valuesFrom, type CustomTestDraft } from "@/workspace/results/validate";
import { sqlSchemaCompletion } from "@/workspace/sql/completion";
import { parseSqlTables } from "@/workspace/sql/tables";

/** SQL problems take only SQL (ADR 0031). */
const SQL_ONLY: Language[] = ["sql"];

const route = getRouteApi("/problems/$problemId");

type Layouts = { main?: Record<string, number>; right?: Record<string, number>; /** Code and drawing of the wide view. */ wide?: Record<string, number> };
const parseLayouts = (v: JsonValue | null): Layouts | undefined =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Layouts) : undefined;

export const CELEBRATE_MS = 1200;

/** Ctrl/Cmd + key, as shown in buttons and tooltips. */
const KEYS = { run: "Ctrl+'", submit: "Ctrl+Enter", focus: "Ctrl+Shift+F" };
const NO_PARAMS: string[] = [];

export function WorkspacePage() {
  const { t, i18n } = useTranslation();
  const { problemId } = route.useParams();
  const navigate = useNavigate({ from: "/problems/$problemId" });
  const search = route.useSearch();
  const reviewMode = search.review === true;
  // A kata (expansion M1) re-solves from memory: starter code, no drafts, help locked.
  const kataState = useKataState();
  const kataView =
    search.kata !== undefined && kataState.data?.started_at === search.kata ? kataState.data : null;
  const inKata = kataState.data?.problems.some((x) => x.id === problemId) === true;
  const compare = search.compare ?? null;
  const interview = useInterviewActive();
  const inInterview = interview.data?.problems.some((x) => x.id === problemId) === true;
  // An AI interview (ADR 0048): the interviewer replaces the Tutor tab and holds the one Submit.
  const aiInterview = useAiInterview(inInterview);
  const aiView = inInterview && aiInterview.data?.problems.some((x) => x.problem_id === problemId) ? aiInterview.data : null;
  const solvedIn = useSolvedLanguages(problemId, !inInterview);
  const reviewState = useReviewState(problemId);
  const reviewActions = useReviewActions();
  const problem = useProblem(problemId);
  const sqlProblem = problem.data?.mode === "sql";
  const allowed = sqlProblem ? SQL_ONLY : inInterview ? interview.data!.languages : JUDGE_LANGUAGES;
  const info = useAppInfo();
  const { keymap, fontSize, ligatures, tabWidth, theme: editorTheme } = useEditorPrefs();
  const [lastLanguage, setLastLanguage] = useSetting<Language>("editor.language", "python", parseLanguage, {
    mirror: true,
  });
  const [layouts, setLayouts] = useSetting<Layouts>("workspace.layout", {}, parseLayouts, { mirror: true });
  const [language, setLanguage] = useState<Language | null>(null);
  /** A language to offer installing (picked in the selector, or the current one). */
  const [installFor, setInstallFor] = useState<Language | null>(null);
  // SQL problems take SQL and nothing else takes SQL: until the language fits the problem
  // (just after opening one), no document is loaded.
  const fits = problem.data !== undefined && language !== null && (language === "sql") === sqlProblem;
  const session = useEditorSession(problemId, fits ? language : null, { review: reviewMode || inKata });
  const docLang = session.doc?.lang ?? null;
  // TypeScript can be edited as plain JavaScript (per problem): only the grammar and the
  // language server change; the draft and the judge stay TypeScript (ADR 0024).
  const [scriptMode, setScriptMode] = useScriptMode(problemId);
  const editLang = docLang === "typescript" && scriptMode === "js" ? "javascript" : docLang;
  const serverInfo = info.data?.language_servers.find((l) => l.language === docLang);
  const docText = useRef("");
  docText.current = session.doc?.text ?? "";
  const server = useLanguageServer(
    problemId,
    editLang,
    docLang === "sql"
      ? "no language server for SQL"
      : serverInfo && !serverInfo.available
        ? (serverInfo.reason ?? "")
        : null,
    () => docText.current,
  );
  // SQL has no language server: complete the problem's tables and columns instead.
  const sqlTables = useMemo(() => parseSqlTables(problem.data?.sql_tables), [problem.data?.sql_tables]);
  const [sqlCompletion, setSqlCompletion] = useState<Extension | null>(null);
  useEffect(() => {
    if (!sqlProblem) {
      setSqlCompletion(null);
      return;
    }
    let live = true;
    void sqlSchemaCompletion(sqlTables).then((ext) => live && setSqlCompletion(ext));
    return () => {
      live = false;
    };
  }, [sqlProblem, sqlTables]);
  const [editorStatus, setEditorStatus] = useState<EditorStatus | null>(null);
  // PHP has no language server on Windows: offer keywords and common functions instead.
  const basicCompletion = docLang === "php" && server.status.state === "unavailable";
  const editorView = useRef<EditorView | null>(null);
  // Your snippets for this language: `/snip` in the editor (expansion M4).
  const snippets = useSnippets();
  const snippetExt = useMemo(
    () => snippetCompletion((snippets.data ?? []).filter((s) => s.language === docLang)),
    [snippets.data, docLang],
  );
  const baseLsp = sqlProblem ? sqlCompletion : basicCompletion ? phpBasicCompletion : server.extension;
  const editorExtras = useMemo(() => [baseLsp ?? [], snippetExt], [baseLsp, snippetExt]);
  // The palette inserts snippets into this editor while it is open.
  useEffect(() => {
    if (editorView.current && docLang) setActiveEditor({ view: editorView.current, language: docLang });
    return () => setActiveEditor(null);
  }, [docLang]);
  const judge = useJudge(problemId);
  // Review mode stays on until a review-mode Submit passes; then the old code may be seen.
  const reviewOutcome = judge.practice?.review?.outcome;
  const reviewPassed = reviewOutcome === "scheduled" || reviewOutcome === "graduated";
  const locked = reviewMode && !reviewPassed;
  const { focus, setFocus } = useFocusMode();
  const [tab, setTab] = useState<ResultsTab>("testcases");
  // Open the interviewer when an AI interview's problem opens.
  const aiOpened = useRef(false);
  useEffect(() => {
    if (aiView && !aiOpened.current) {
      aiOpened.current = true;
      setTab("tutor");
    }
  }, [aiView !== null]);
  const [customs, setCustoms] = useState<CustomTestDraft[]>([]);
  const [celebrate, setCelebrate] = useState(false);
  const problemPanel = useRef<PanelImperativeHandle | null>(null);
  const resultsPanel = useRef<PanelImperativeHandle | null>(null);
  const layoutTimer = useRef<number | undefined>(undefined);

  // An SQL problem opens in SQL; leaving it for a code problem goes back to the last code
  // language (SQL is never remembered as the editor language).
  useEffect(() => {
    if (!problem.data || language === null) return;
    if (sqlProblem && language !== "sql") setLanguage("sql");
    else if (!sqlProblem && language === "sql") setLanguage(lastLanguage);
  }, [problem.data, sqlProblem, language, lastLanguage]);

  // In a mock interview only its languages may be used on its problems.
  useEffect(() => {
    if (inInterview && language && !allowed.includes(language)) void changeLanguage(allowed[0]);
  }, [inInterview, language]);

  // Mock interviews pick problems never opened (ADR 0020).
  useEffect(() => {
    void api.markOpened(problemId).catch(() => {});
  }, [problemId]);

  // A kata problem's clock starts when it first opens.
  const kataStarted = kataView?.started_at ?? null;
  useEffect(() => {
    if (kataStarted !== null) void api.kataOpen(problemId).catch(() => {});
  }, [problemId, kataStarted]);

  // Starting language: this problem's latest draft, else the last language used.
  useEffect(() => {
    let live = true;
    setLanguage(null);
    setCustoms([]);
    api
      .lastLanguage(problemId)
      .then((l) => live && setLanguage(l ?? lastLanguage))
      .catch(() => live && setLanguage(lastLanguage));
    return () => {
      live = false;
    };
    // Only when the problem changes; lastLanguage is the fallback at that moment.
  }, [problemId]);

  const signature = useMemo(() => (problem.data ? parseSignature(problem.data.signature) : null), [problem.data]);
  // A program problem's custom test is its stdin text, as typed (ADR 0028).
  const program = problem.data?.mode === "program";
  const customInputs: (CustomInput | null)[] = program
    ? customs.map((c) => ({ stdin: c.values.stdin ?? "" }))
    : signature
      ? customs.map((c) => validateCustom(signature, c.values).input)
      : [];
  const customsValid = customInputs.every((i) => i !== null);
  const complexity = useComplexity(problemId, judge.judged);
  const profiling = complexity.state.status === "running";
  const busy = judge.busy !== null || profiling;
  const ready = !busy && language !== null && session.code !== null;

  // The debugger (ADR 0022): replay runs of one test; the editor is read-only meanwhile.
  const dbg = useDebugger(problemId, language, session.docKey);
  const debugLanguages = useDebugLanguages();
  // Program problems can be debugged in Python and TypeScript (ADR 0028, 0023).
  const programNoDebug = program && language !== "python" && language !== "typescript";
  const canDebug = language !== null && (debugLanguages.data ?? []).includes(language) && !programNoDebug;
  // The last test debugged here (F5 debugs it again). Kept per problem: the page is reused
  // when another problem opens, and another problem's input would not fit its signature.
  const lastDebugCase = useRef<{ problem: string; input: CustomInput; label: string } | null>(null);
  const startDebug = useCallback(
    async (input: CustomInput, label: string, tab: "debug" | "visualize" = "debug") => {
      if (!ready || !canDebug || session.code === null) return;
      lastDebugCase.current = { problem: problemId, input, label };
      setTab(tab);
      await session.flush();
      await dbg.start(session.code, input, label, tab === "visualize" ? { entryLine: entryLine(session.code, signature?.name) } : {});
    },
    [ready, canDebug, session, dbg, problemId, signature],
  );
  const debugCase: DebugCase = {
    onDebug: (input, label) => void startDebug(input, label),
    disabledReason: !canDebug
      ? t(sqlProblem ? "debug.sqlUnsupported" : programNoDebug ? "debug.programUnsupported" : "debug.unsupported")
      : busy || dbg.busy
        ? t("debug.busy")
        : null,
  };
  // The failing-test shrinker (ADR 0030): the code in the editor now, never alongside a
  // judge run or a debug session; its result can join the custom tests.
  const shrinkCase: ShrinkCase | null =
    language && signature && !sqlProblem
      ? {
          problemId,
          language,
          code: () => session.doc?.text ?? "",
          disabledReason: busy || dbg.busy || dbg.active ? t("results.shrink.busy") : null,
          onShrunk: () => {
            if (judge.lastKind === "submit" && judge.submissionId !== null) {
              void api.tagShrunk(judge.submissionId).catch(() => {});
            }
          },
          addCustom: (input) => {
            setCustoms((cs) => [...cs, { id: Math.max(0, ...cs.map((c) => c.id)) + 1, values: valuesFrom(signature, input) }]);
            setTab("testcases");
          },
        }
      : null;
  // A reference session's lines are the reference's: never highlighted in the editor.
  const debugCurrent = dbg.view?.state.state === "paused" && !dbg.reference ? dbg.view.state.line : null;
  // The wide view of Visualize (D8) lies over the panels, which stay mounted and untouched
  // behind it. It ends with the session, or when the window gets too narrow. Never for the
  // reference: its code is shown only in Side by side (ADR 0043).
  const [wideAsked, setWideAsked] = useState(false);
  const wideRoom = useMedia(WIDE_QUERY);
  const wideOffered = wideRoom && dbg.view !== null && !dbg.reference;
  const wideOn = wideAsked && wideOffered;
  const wideFrom = useRef<HTMLElement | null>(null);
  const wideEditor = useRef<EditorView | null>(null);
  useEffect(() => {
    if (wideAsked && !wideOffered) setWideAsked(false);
  }, [wideAsked, wideOffered]);
  const toggleWide = useCallback(() => {
    setWideAsked((on) => {
      if (!on) wideFrom.current = document.activeElement as HTMLElement | null;
      return !on;
    });
  }, []);
  // Focus goes back to where it was, without scrolling anything there.
  const wasWide = useRef(false);
  useEffect(() => {
    if (wasWide.current && !wideOn && wideFrom.current?.isConnected) wideFrom.current.focus({ preventScroll: true });
    wasWide.current = wideOn;
  }, [wideOn]);
  const wide = useMemo<Wide>(() => ({ offered: wideOffered, on: wideOn, toggle: toggleWide }), [wideOffered, wideOn, toggleWide]);
  const showPaused = useCallback((v: EditorView | null, line: number | null) => {
    if (v && line !== null && line <= v.state.doc.lines) revealLines(v, [{ from: line, to: line }]);
  }, []);
  useEffect(() => showPaused(wideEditor.current, debugCurrent), [debugCurrent, showPaused]);
  // The AI tutor's highlighted lines (ADR 0045): set by a tutor answer or a line chip, cleared
  // when the document changes.
  const [tutorLines, setTutorLines] = useState<LineRange[]>([]);
  const [openProblemTab, setOpenProblemTab] = useState<{ tab: "hints"; n: number } | null>(null);
  const tutorEditor = useMemo(() => tutorLinesExtension(tutorLines), [tutorLines]);
  useEffect(() => revealLines(editorView.current, tutorLines), [tutorLines]);
  useEffect(() => setTutorLines([]), [session.doc?.key]);
  const tutorContext = useMemo<TutorContext>(
    () => ({
      problemId,
      language,
      scriptMode: scriptMode === "js",
      code: session.code ?? "",
      report: judge.report,
      lastKind: judge.lastKind,
      submissionId: judge.submissionId,
      estimate:
        complexity.state.status === "done" && complexity.state.view.estimate && judge.judged
          ? { class: complexity.state.view.estimate.class, code: judge.judged.code }
          : null,
    }),
    [problemId, language, scriptMode, session.code, judge.report, judge.lastKind, judge.submissionId, complexity.state, judge.judged],
  );
  // "Show in the debugger" for an explanation step: a session on the editor's code (the editor is
  // read-only while it's open, so its code is the explained code unless the answer is stale).
  const showLines = dbg.showLines;
  const tutorDebug = useMemo<TutorDebug>(
    () => ({ canShow: dbg.active && !dbg.reference, show: (r) => showLines(r.from, r.to) }),
    [dbg.active, dbg.reference, showLines],
  );
  const debugEditor = useMemo(
    () =>
      canDebug
        ? debugExtension({
            breakpoints: new Set(dbg.breakpoints),
            current: debugCurrent,
            onToggle: dbg.toggleBreakpoint,
            label: t("debug.gutter"),
          })
        : null,
    [canDebug, dbg.breakpoints, debugCurrent, dbg.toggleBreakpoint, t],
  );
  // A session belongs to one problem and language.
  const stopDebug = useRef(dbg.stop);
  stopDebug.current = dbg.stop;
  useEffect(() => () => void stopDebug.current(), [problemId, language]);

  const run = useCallback(async () => {
    if (!ready || !language || session.code === null) return;
    if (!customsValid) {
      setTab("testcases");
      return;
    }
    // A reference session (ADR 0043) ends first: leaving the Visualize tab would otherwise
    // replay it while the run needs the judge (one sandbox run at a time).
    if (dbg.reference) await dbg.stop();
    setWideAsked(false);
    setTab("result");
    await session.flush();
    await judge.run(language, session.code, customInputs.filter((i) => i !== null));
  }, [ready, language, session, customsValid, customInputs, judge, dbg]);

  // A custom input was refused (its constraints, keys, or the reference): show why where
  // the input is edited.
  useEffect(() => {
    if (isAppError(judge.error) && judge.error.code === "invalid_custom_input") setTab("testcases");
  }, [judge.error]);

  const submit = useCallback(async () => {
    if (!ready || !language || session.code === null) return;
    if (dbg.reference) await dbg.stop();
    setWideAsked(false);
    setTab("result");
    await session.flush();
    await judge.submit(language, session.code, { review: locked, kata: kataView?.started_at ?? null });
  }, [ready, language, session, judge, locked, kataView, dbg]);

  // A brief celebration when a submission is Accepted.
  useEffect(() => {
    if (judge.lastKind === "submit" && judge.report?.verdict === "accepted") {
      setCelebrate(true);
      const id = window.setTimeout(() => setCelebrate(false), CELEBRATE_MS);
      return () => window.clearTimeout(id);
    }
  }, [judge.report, judge.lastKind]);

  const toggleFocus = useCallback(() => setFocus(!focus), [focus, setFocus]);

  // Focus mode hides the problem pane too; leaving the workspace leaves focus mode.
  useEffect(() => {
    if (focus) problemPanel.current?.collapse();
    else problemPanel.current?.expand();
  }, [focus]);
  useEffect(() => () => setFocus(false), [setFocus]);

  // Shortcuts (the editor binds Run/Submit itself so they win over its own keymap).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const mod = e.ctrlKey || e.metaKey;
      // Debugger keys (ADR 0022). F5, F10 and F11 never reach WebView2 (reload, full
      // screen) while the workspace is open.
      // F9: toggle a breakpoint on the cursor's line (keyboard access to the gutter).
      if (e.key === "F9" && canDebug && editorView.current) {
        e.preventDefault();
        const v = (wideOn && wideEditor.current) || editorView.current;
        dbg.toggleBreakpoint(v.state.doc.lineAt(v.state.selection.main.head).number);
        return;
      }
      if (e.key === "F5" || e.key === "F10" || e.key === "F11") {
        e.preventDefault();
        if (!canDebug) return;
        if (e.key === "F5" && e.shiftKey && mod) void dbg.act("restart");
        else if (e.key === "F5" && e.shiftKey) void dbg.stop();
        else if (e.key === "F5" && dbg.active) void dbg.act("continue");
        else if (e.key === "F5") {
          const first = problem.data?.public_tests[0];
          const last = lastDebugCase.current?.problem === problemId ? lastDebugCase.current : null;
          const target =
            last ?? (first ? { input: first.input, label: `${t("results.testKind.public")} ${first.index}` } : null);
          if (target) void startDebug(target.input, target.label);
        } else if (e.key === "F10" && e.shiftKey) void dbg.act("step_back");
        else if (e.key === "F10") void dbg.act("step_over");
        else if (e.key === "F11" && e.shiftKey) void dbg.act("step_out");
        else if (e.key === "F11") void dbg.act("step_into");
        return;
      }
      if (mod && e.key === "Enter") {
        e.preventDefault();
        void submit();
      } else if (mod && e.key === "'") {
        e.preventDefault();
        void run();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        toggleFocus();
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "e") {
        if (!wideOffered) return;
        e.preventDefault();
        toggleWide();
      } else if (e.key === "Escape" && wideOn) {
        if (!(e.target as HTMLElement | null)?.closest?.('[role="dialog"], [role="listbox"], [role="menu"]')) toggleWide();
      } else if (e.key === "Escape" && focus) {
        // Vim uses Escape inside the editor; only leave focus mode from elsewhere.
        const inEditor = (e.target as HTMLElement | null)?.closest(".cm-editor");
        if (!inEditor) setFocus(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, submit, toggleFocus, focus, setFocus, canDebug, dbg, startDebug, problem.data, problemId, t, wideOn, wideOffered, toggleWide]);

  const changeLanguage = async (next: Language) => {
    if (next === language) return;
    await session.flush();
    setLanguage(next);
    setLastLanguage(next);
  };

  const saveLayout = (which: keyof Layouts, layout: Record<string, number>) => {
    window.clearTimeout(layoutTimer.current);
    layoutTimer.current = window.setTimeout(() => setLayouts({ ...layouts, [which]: layout }), 400);
  };

  const togglePanel = (ref: React.RefObject<PanelImperativeHandle | null>) => {
    const p = ref.current;
    if (!p) return;
    if (p.isCollapsed()) p.expand();
    else p.collapse();
  };

  if (problem.isPending) {
    return (
      <div className="space-y-3 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (problem.error) {
    return (
      <div className="p-6">
        <ErrorNotice error={problem.error} onRetry={() => void problem.refetch()} />
      </div>
    );
  }
  const p = problem.data;
  const runtimes = new Map((info.data?.toolchains ?? []).map((tc) => [tc.language, tc]));
  // SQL runs on Python's sqlite3 (ADR 0031): its "toolchain" is Python's.
  const toolchains = { get: (l: Language) => runtimes.get(l === "sql" ? "python" : l) };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="workspace">
      <InstallDialog
        language={installFor}
        onOpenChange={(open) => !open && setInstallFor(null)}
        onInstalled={(l) => {
          if (l !== language) void changeLanguage(l);
        }}
      />
      <PlacementBanner problemId={problemId} />
      <Tour />
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        {!focus && (
          <Button asChild variant="ghost" size="icon" className="size-8">
            <Link to="/library" aria-label={t("workspace.back")}>
              <ArrowLeft aria-hidden />
            </Link>
          </Button>
        )}
        <h1 className="truncate text-base font-semibold">{p.title}</h1>
        <DifficultyLabel difficulty={p.difficulty} className="text-xs" />
        <ModeLabel mode={p.mode} />
        <FixLabel fix={p.fix} />
        <PackLabel pack={p.pack} />
        <div className="ml-auto flex items-center gap-2">
          {focus && <InterviewTimer place="header" />}
          {focus && <FocusTimer place="header" />}
          {!inInterview && !inKata && !sqlProblem && (solvedIn.data?.length ?? 0) > 0 && (
            <SolveInMenu
              solved={solvedIn.data ?? []}
              current={language}
              onPick={(from, to) => {
                void navigate({ search: (prev) => ({ ...prev, compare: from }), replace: true });
                if (to !== language) void changeLanguage(to);
              }}
            />
          )}
          <AddToListMenu problem={p.id} size="sm" />
          {reviewState.data ? (
            <span
              className="hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex"
              data-testid="review-queued"
            >
              <RotateCcw aria-hidden className="size-3.5" />
              {t("practice.review.inQueue", { date: formatDay(reviewState.data.due_on, i18n.language) })}
            </span>
          ) : (
            reviewState.data === null && (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5"
                onClick={() => reviewActions.add.mutate(p.id)}
                title={t("practice.review.add")}
              >
                <RotateCcw aria-hidden />
                <span className="hidden xl:inline">{t("practice.review.add")}</span>
              </Button>
            )
          )}
          <span className="text-xs text-muted-foreground" aria-live="polite" data-testid="save-state">
            {session.save === "saving"
              ? t("workspace.save.saving")
              : session.save === "saved"
                ? t("workspace.save.saved")
                : session.save === "error"
                  ? t("workspace.save.error")
                  : ""}
          </span>
          <Select
            value={language ?? undefined}
            onValueChange={(v) => {
              const l = v as Language;
              const tc = toolchains.get(l);
              // Not installed: offer to install instead of switching to a dead end.
              if (tc !== undefined && !tc.present) setInstallFor(l === "sql" ? "python" : l);
              else void changeLanguage(l);
            }}
            disabled={busy}
          >
            <SelectTrigger size="sm" className="w-36" aria-label={t("workspace.language")}>
              <SelectValue placeholder={t("common.loading")} />
            </SelectTrigger>
            <SelectContent>
              {allowed.map((l) => {
                const tc = toolchains.get(l);
                const missing = tc !== undefined && !tc.present;
                return (
                  <SelectItem key={l} value={l}>
                    {t(`languages.${l}`)}
                    {missing && (
                      <span className="text-xs text-muted-foreground"> · {t("install.notInstalled")}</span>
                    )}
                  </SelectItem>
                );
              })}
            </SelectContent>
          </Select>
          {language === "typescript" && (
            <ScriptModeToggle mode={scriptMode} onChange={setScriptMode} disabled={busy} />
          )}
          <ShortcutButton
            tour="run"
            label={t("workspace.run")}
            keys={KEYS.run}
            onClick={() => void run()}
            disabled={!ready}
            variant="outline"
            icon={judge.busy === "run" ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
          />
          {/* In an AI interview the session's one Submit is in the interviewer's tab. */}
          {!aiView && (
            <ShortcutButton
              tour="submit"
              label={t("workspace.submit")}
              keys={KEYS.submit}
              onClick={() => void submit()}
              disabled={!ready}
              icon={judge.busy === "submit" ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
            />
          )}
          <IconToggle
            label={t("workspace.toggleProblem")}
            onClick={() => togglePanel(problemPanel)}
            disabled={wideOn}
            icon={<PanelLeft aria-hidden />}
          />
          <IconToggle
            label={t("workspace.toggleResults")}
            onClick={() => togglePanel(resultsPanel)}
            disabled={wideOn}
            icon={<PanelBottom aria-hidden />}
          />
          <IconToggle
            label={`${focus ? t("workspace.focusExit") : t("workspace.focusEnter")} (${KEYS.focus})`}
            onClick={toggleFocus}
            pressed={focus}
            icon={focus ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
          />
        </div>
      </div>

      <FollowupTabs problem={p} />
      <FollowupBanner problem={p} />
      {kataView && (
        <div className="border-b px-3 py-2">
          <KataBar view={kataView} problemId={problemId} outcome={judge.kata} />
        </div>
      )}
      {reviewMode && (
        <div
          role="status"
          data-testid="review-banner"
          className="flex items-center gap-2 border-b bg-muted/40 px-3 py-1.5 text-sm"
        >
          <RotateCcw aria-hidden className="size-4 shrink-0" />
          {reviewPassed
            ? reviewOutcome === "graduated"
              ? t("practice.review.graduated")
              : t("practice.review.passed", {
                  date: formatDay(
                    judge.practice?.review?.outcome === "scheduled" ? judge.practice.review.due_on : "",
                    i18n.language,
                  ),
                })
            : t("practice.review.banner")}
          {reviewPassed && <SavedReflection problemId={problemId} />}
        </div>
      )}
      <WideContext.Provider value={wide}>
      <div className="relative min-h-0 flex-1">
      <div inert={wideOn} className={cn("flex h-full min-h-0 flex-col", wideOn && "invisible")} data-testid="workspace-panels">
      <ResizablePanelGroup
        orientation="horizontal"
        className="min-h-0 flex-1"
        defaultLayout={layouts.main}
        onLayoutChanged={(l) => saveLayout("main", l)}
      >
        <ResizablePanel id="problem" panelRef={problemPanel} defaultSize="40" minSize="20" collapsible collapsedSize="0">
          <section aria-label={t("workspace.problemPane")} className="h-full min-h-0">
            <ProblemPane
              key={p.id}
              problem={p}
              currentCode={session.code}
              currentLanguage={language}
              openTab={openProblemTab}
              editorialExtra={
                language && !inInterview && !inKata
                  ? (text) => <EditorialAsk context={tutorContext} text={text} onLines={setTutorLines} />
                  : undefined
              }
              locks={
                inInterview
                  ? { tabs: ["hints", "editorial", "submissions", "history"], reason: "interview" }
                  : inKata
                    ? { tabs: ["hints", "editorial", "submissions", "notes", "history"], reason: "kata" }
                  : locked
                    ? { tabs: ["submissions", "history"], reason: "review" }
                    : null
              }
              onRestored={(l) => {
                session.reload(l);
                if (l !== language) setLanguage(l);
              }}
            />
          </section>
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel id="work" minSize="30">
          <ResizablePanelGroup
            orientation="vertical"
            defaultLayout={layouts.right}
            onLayoutChanged={(l) => saveLayout("right", l)}
          >
            <ResizablePanel id="editor" defaultSize="62" minSize="20">
              {session.loadError ? (
                <div className="p-4">
                  <ErrorNotice error={session.loadError} />
                </div>
              ) : !session.doc ? (
                <Skeleton className="m-4 h-40" />
              ) : (
                <div className="flex h-full min-h-0 flex-col">
                  <FixBanner
                    problem={p}
                    language={session.doc.lang}
                    onReset={() => void session.resetToStarter(session.doc!.lang)}
                  />
                  {toolchains.get(session.doc.lang)?.present === false && (
                    <div
                      role="status"
                      data-testid="language-missing"
                      className="flex items-center gap-3 border-b bg-muted/40 px-3 py-2 text-sm"
                    >
                      <span className="min-w-0 flex-1">
                        {session.doc.lang === "sql"
                          ? t("sqlProblem.needsPython")
                          : t("install.missingTitle", { language: t(`languages.${session.doc.lang}`) })}
                      </span>
                      <Button
                        size="sm"
                        className="h-7 gap-1.5"
                        onClick={() => setInstallFor(session.doc!.lang === "sql" ? "python" : session.doc!.lang)}
                      >
                        <Download aria-hidden className="size-3.5" />
                        {t("install.install")}
                      </Button>
                    </div>
                  )}
                  <div className="flex min-h-0 flex-1">
                    {compare && !inInterview && (
                      <CompareView
                        problem={p.id}
                        language={compare}
                        onClose={() =>
                          void navigate({ search: (prev) => ({ ...prev, compare: undefined }), replace: true })
                        }
                      />
                    )}
                    <div className="min-h-0 min-w-0 flex-1">
                    <CodeEditor
                      docKey={session.docKey}
                      value={session.doc.text}
                      lang={editLang ?? session.doc.lang}
                      keymap={keymap}
                      fontSize={fontSize}
                      ligatures={ligatures}
                      tabWidth={tabWidth}
                      colorTheme={editorTheme}
                      lspExtension={editorExtras}
                      debugExtension={debugEditor}
                      tutorExtension={tutorEditor}
                      readOnly={dbg.active && !dbg.reference}
                      ariaLabel={t("workspace.editorLabel", { language: t(`languages.${session.doc.lang}`) })}
                      onChange={(text) => {
                        session.onChange(text);
                        server.wake();
                      }}
                      onRun={() => void run()}
                      onSubmit={() => void submit()}
                      onStatus={setEditorStatus}
                      onView={(v) => {
                        editorView.current = v;
                        setActiveEditor(v && docLang ? { view: v, language: docLang } : null);
                      }}
                    />
                    </div>
                  </div>
                  <EditorStatusBar
                    language={session.doc.lang}
                    server={server.status}
                    basicCompletion={basicCompletion}
                    completionNote={session.doc.lang === "sql" ? t("sqlProblem.completion") : undefined}
                    onInstall={() => setInstallFor(session.doc!.lang)}
                    status={editorStatus}
                    onFormat={() => {
                      if (editorView.current) formatDocument(editorView.current);
                    }}
                  />
                </div>
              )}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel id="results" panelRef={resultsPanel} defaultSize="38" minSize="12" collapsible collapsedSize="0">
              <section aria-label={t("workspace.resultsPane")} className="h-full min-h-0 border-t">
                <DebugCaseContext.Provider value={debugCase}>
                <ShrinkContext.Provider value={shrinkCase}>
                <ResultsPane
                  problem={p}
                  signature={signature}
                  tab={tab}
                  onTab={setTab}
                  customs={customs}
                  validatorNeedsPython={p.has_validator && toolchains.get("python")?.present === false}
                  onInstallPython={() => setInstallFor("python")}
                  onCustoms={setCustoms}
                  busy={busy}
                  phase={judge.phase}
                  report={judge.report}
                  error={judge.error}
                  celebrate={celebrate}
                  practice={judge.lastKind === "submit" ? judge.practice : null}
                  complexity={
                    judge.report?.verdict === "accepted" &&
                    ((p.profile && judge.judged) || (judge.lastKind === "submit" && !inKata && !inInterview)) ? (
                      <>
                        {p.profile && judge.judged && (
                          <ComplexityPanel state={complexity.state} onMeasure={() => void complexity.measure()} disabled={busy} />
                        )}
                        {judge.lastKind === "submit" && !inKata && !inInterview && <ReflectionCard problemId={problemId} />}
                      </>
                    ) : null
                  }
                  tutorLabel={aiView ? t("interviewer.tab") : undefined}
                  tutorPanel={
                    aiView ? (
                      <InterviewerPanel
                        view={aiView}
                        context={{
                          problemId,
                          language,
                          scriptMode: scriptMode === "js",
                          code: session.code ?? "",
                          report: judge.report,
                          lastKind: judge.lastKind,
                          submissionId: judge.submissionId,
                        }}
                        titles={new Map((interview.data?.problems ?? []).map((x) => [x.id, x.title]))}
                        onLines={setTutorLines}
                        onSubmit={() => void submit()}
                        submitDisabled={!ready}
                      />
                    ) : language ? (
                      <TutorPanel
                        context={tutorContext}
                        locked={inInterview ? "interview" : inKata ? "kata" : null}
                        onLines={setTutorLines}
                        onOpenHints={() => setOpenProblemTab((o) => ({ tab: "hints", n: (o?.n ?? 0) + 1 }))}
                        selection={editorStatus?.selection ?? null}
                        debug={tutorDebug}
                      />
                    ) : null
                  }
                  stressPanel={
                    language ? (
                      <StressPanel problemId={problemId} language={language} mode={p.mode} />
                    ) : null
                  }
                  visualizePanel={
                    canDebug || dbg.view ? (
                      <VisualizeBottom
                        dbg={dbg}
                        problem={problemId}
                        params={signature?.params.map((p) => p.name) ?? NO_PARAMS}
                        pattern={p.pattern}
                        failure={judge.report?.first_failure ?? null}
                        judged={judge.report !== null}
                        disabledReason={debugCase.disabledReason}
                        onTrace={(input, label) => void startDebug(input, label, "visualize")}
                        example={
                          p.public_tests[0]
                            ? { input: p.public_tests[0].input, label: t("debug.visualize.example", { n: p.public_tests[0].index }) }
                            : null
                        }
                        onCompare={async (input) => {
                          // The backend holds one session: end yours first; both sides run in turn.
                          await dbg.stop();
                          await session.flush();
                          return compareWithReference({
                            problem: problemId,
                            language: language!,
                            code: session.code ?? "",
                            input,
                            entryLine: entryLine(session.code ?? "", signature?.name),
                          });
                        }}
                        code={session.code ?? ""}
                        onSideBySide={async (input) => {
                          // One session at a time: yours ends first; both sides run in turn.
                          await dbg.stop();
                          await session.flush();
                          return traceSideBySide({
                            problem: problemId,
                            language: language!,
                            code: session.code ?? "",
                            input,
                            params: signature?.params.map((p) => p.name) ?? NO_PARAMS,
                            entryLine: entryLine(session.code ?? "", signature?.name),
                          });
                        }}
                        onReference={(input, label) => {
                          setTab("visualize");
                          void dbg.startReference(input, label);
                        }}
                      />
                    ) : null
                  }
                  debugPanel={
                    canDebug || dbg.view ? (
                      <DebugPanel
                        dbg={dbg}
                        problem={problemId}
                        params={signature?.params.map((p) => p.name) ?? NO_PARAMS}
                        program={program}
                      />
                    ) : null
                  }
                />
                </ShrinkContext.Provider>
                </DebugCaseContext.Provider>
              </section>
            </ResizablePanel>
          </ResizablePanelGroup>
        </ResizablePanel>
      </ResizablePanelGroup>
      </div>
      {wideOn && session.doc && (
        <WideView
          dbg={dbg}
          problem={problemId}
          params={signature?.params.map((p) => p.name) ?? NO_PARAMS}
          program={program}
          layout={layouts.wide}
          onLayout={(l) => saveLayout("wide", l)}
          code={
            <CodeEditor
              docKey={`wide:${session.docKey}`}
              value={session.doc.text}
              lang={editLang ?? session.doc.lang}
              keymap={keymap}
              fontSize={fontSize}
              ligatures={ligatures}
              tabWidth={tabWidth}
              colorTheme={editorTheme}
              debugExtension={debugEditor}
              readOnly
              ariaLabel={t("workspace.editorLabel", { language: t(`languages.${session.doc.lang}`) })}
              onView={(v) => {
                wideEditor.current = v;
                showPaused(v, debugCurrent);
              }}
            />
          }
        />
      )}
      </div>
      </WideContext.Provider>
    </div>
  );
}

function ShortcutButton({
  tour,
  label,
  keys,
  icon,
  onClick,
  disabled,
  variant = "default",
}: {
  /** The tour's anchor (onboarding/Tour.tsx). */
  tour?: string;
  label: string;
  keys: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled: boolean;
  variant?: "default" | "outline";
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="sm" variant={variant} onClick={onClick} disabled={disabled} aria-keyshortcuts={keys} data-tour={tour}>
          {icon}
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{keys}</TooltipContent>
    </Tooltip>
  );
}

function IconToggle({
  label,
  icon,
  onClick,
  pressed,
  disabled,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon" variant="ghost" className="size-8" onClick={onClick} aria-label={label} aria-pressed={pressed} disabled={disabled}>
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
