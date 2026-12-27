// The solve page (ADR 0013, 0052): the header, one-line bars, and the problem, the editor and
// the results in one of three layouts. Loaded lazily, so CodeMirror, KaTeX and Markdown stay
// out of the other routes.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Download, RotateCcw } from "lucide-react";
import type { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import { formatDocument } from "@codemirror/lsp-client";
import type { JsonValue, Language } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorNotice } from "@/components/ErrorNotice";
import { PlacementBanner } from "@/onboarding/PlacementBanner";
import { Tour } from "@/onboarding/Tour";
import { InstallDialog } from "@/languages/InstallDialog";
import { api } from "@/lib/api";
import { isAppError } from "@/lib/errors";
import { useFocusMode } from "@/lib/focus";
import { useInterviewActive, useSolvedLanguages } from "@/lib/modes";
import { KataBar } from "@/practice/kata";
import { ReflectionCard, SavedReflection } from "@/practice/journal";
import { useSnippets } from "@/practice/snippets";
import { setActiveEditor } from "@/lib/editorBridge";
import { FollowupBar } from "@/workspace/Followups";
import { FixBanner } from "@/workspace/FixBanner";
import { StressPanel } from "@/workspace/results/Stress";
import { snippetCompletion } from "@/workspace/editor/snippets";
import { useKataState } from "@/lib/kata";
import { CompareView } from "@/practice/crossLanguage";
import { useAppInfo, useProblem } from "@/lib/queries";
import { formatDay } from "@/practice/shared";
import { JUDGE_LANGUAGES, parseLanguage, useEditorPrefs, useSetting } from "@/lib/settings";
import { CodeEditor, type EditorStatus } from "@/workspace/editor/CodeEditor";
import { EditorStatusBar } from "@/workspace/editor/lsp/EditorStatusBar";
import { phpBasicCompletion } from "@/workspace/editor/phpCompletions";
import { useLanguageServer } from "@/workspace/editor/lsp/useLanguageServer";
import { useComplexity, useEditorSession, useJudge } from "@/workspace/hooks";
import { ProblemPane, type ProblemTab } from "@/workspace/problem/ProblemPane";
import { TutorPanel, type TutorContext } from "@/tutor/TutorPanel";
import { EditorialAsk } from "@/tutor/EditorialAsk";
import type { TutorDebug } from "@/tutor/ExplainAnswer";
import { revealLines, tutorLinesExtension } from "@/tutor/lines";
import { InterviewerPanel } from "@/tutor/InterviewerPanel";
import { useAiInterview } from "@/lib/queries";
import type { LineRange } from "@/bindings";
import { ComplexityPanel } from "@/workspace/results/ComplexityPanel";
import { useScriptMode } from "@/workspace/editor/ScriptMode";
import { ResultsPane, type ResultsTab } from "@/workspace/results/ResultsPane";
import { DebugPanel } from "@/workspace/debug/DebugPanel";
import { VisualizeBottom } from "@/workspace/debug/visualize/VisualizeBottom";
import { WideContext, type Wide } from "@/workspace/debug/wide";
import { Panes, type PanesHandle } from "@/workspace/layout/Panes";
import { SlimBar } from "@/workspace/layout/SlimBar";
import { SolveHeader } from "@/workspace/layout/SolveHeader";
import { parseLayouts, type SavedLayouts, type WorkLayout } from "@/workspace/layout/layouts";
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

export const CELEBRATE_MS = 1200;

const asIs = (v: JsonValue | null): JsonValue | undefined => v ?? undefined;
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
  const problem = useProblem(problemId);
  const sqlProblem = problem.data?.mode === "sql";
  const allowed = sqlProblem ? SQL_ONLY : inInterview ? interview.data!.languages : JUDGE_LANGUAGES;
  const info = useAppInfo();
  const { keymap, fontSize, ligatures, tabWidth, theme: editorTheme } = useEditorPrefs();
  const [lastLanguage, setLastLanguage] = useSetting<Language>("editor.language", "python", parseLanguage, {
    mirror: true,
  });
  // The layout and each one's pane sizes, also as saved by older versions.
  const [layoutValue, setLayoutValue] = useSetting<JsonValue>("workspace.layout", {}, asIs, { mirror: true });
  const saved = useMemo(() => parseLayouts(layoutValue), [layoutValue]);
  const layout = saved.layout ?? "text";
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
  const [tab, openTab] = useState<ResultsTab>("testcases");
  const panes = useRef<PanesHandle | null>(null);
  const kept = useRef(saved);
  kept.current = saved;
  const keep = useCallback(
    (change: (s: SavedLayouts) => SavedLayouts) => {
      const next = change(kept.current);
      kept.current = next;
      setLayoutValue(next as JsonValue);
    },
    [setLayoutValue],
  );
  // The layout before this one: where Esc, the shortcut and an opened tab go back to.
  const before = useRef<WorkLayout>("text");
  const chooseLayout = useCallback(
    (next: WorkLayout) => {
      const now = kept.current.layout ?? "text";
      // The one in use again: what was dragged to the edge opens again.
      if (next === now) panes.current?.restore();
      else {
        before.current = now;
        keep((s) => ({ ...s, layout: next }));
      }
    },
    [keep],
  );
  const togglePicture = useCallback(
    () => chooseLayout((kept.current.layout ?? "text") !== "picture" ? "picture" : before.current === "picture" ? "text" : before.current),
    [chooseLayout],
  );
  // A problem opens with its text: Code and picture has no place for it and, before a run,
  // nothing to draw. The other two layouts are kept from problem to problem.
  useLayoutEffect(() => {
    before.current = "text";
    if (kept.current.layout === "picture") keep((s) => ({ ...s, layout: "text" }));
  }, [problemId, keep]);
  /** Something shows in the results: they come into view, whatever the layout. */
  const setTab = useCallback(
    (next: ResultsTab) => {
      openTab(next);
      if (kept.current.layout === "code") chooseLayout(before.current === "picture" ? "picture" : "text");
      else panes.current?.showResults();
    },
    [chooseLayout],
  );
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
    onSee: (input, label) => {
      void startDebug(input, label, "visualize");
      if (kept.current.layout !== "picture") chooseLayout("picture");
      // The button that was pressed is gone with its tab: the keyboard goes on from the tabs.
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-pane=results] [role=tab][data-state=active]")?.focus());
    },
    available: canDebug,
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
  // Code and picture is a layout, not another page: the drawings of a session are larger there.
  const wide = useMemo<Wide>(() => ({ on: layout === "picture", toggle: togglePicture }), [layout, togglePicture]);
  // The running line stays in view while the program steps.
  useEffect(() => {
    const v = editorView.current;
    if (v && debugCurrent !== null && debugCurrent <= v.state.doc.lines) revealLines(v, [{ from: debugCurrent, to: debugCurrent }]);
  }, [debugCurrent, layout]);
  // The AI tutor's highlighted lines (ADR 0045): set by a tutor answer or a line chip, cleared
  // when the document changes.
  const [tutorLines, setTutorLines] = useState<LineRange[]>([]);
  const [openProblemTab, setOpenProblemTab] = useState<{ tab: ProblemTab; n: number } | null>(null);
  /** The text may be out of view in this layout. */
  const openText = (tab: ProblemTab) => {
    if (kept.current.layout !== undefined && kept.current.layout !== "text") chooseLayout("text");
    setOpenProblemTab((o) => ({ tab, n: (o?.n ?? 0) + 1 }));
  };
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

  // Focus mode hides the side menu; leaving the page leaves focus mode.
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
        const v = editorView.current;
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
        e.preventDefault();
        togglePicture();
      } else if (e.key === "Escape") {
        // Vim uses Escape inside the editor, and a field or a menu has its own use for it.
        const at = e.target as HTMLElement | null;
        if (at?.closest?.('.cm-editor') && !dbg.active) return;
        if (at?.closest?.('input, textarea, select, [role="dialog"], [role="listbox"], [role="menu"]')) return;
        if (kept.current.layout === "picture") togglePicture();
        else if (focus) setFocus(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, submit, toggleFocus, focus, setFocus, canDebug, dbg, startDebug, problem.data, problemId, t, setTab, togglePicture]);

  const changeLanguage = async (next: Language) => {
    if (next === language) return;
    await session.flush();
    setLanguage(next);
    setLastLanguage(next);
  };

  if (problem.isPending) {
    return (
      <div className="space-y-3 p-8">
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
    <div className="flex h-full min-h-0 flex-col gap-3 px-[18px] pt-3.5 pb-[18px] max-[1279px]:gap-2.5 max-[1279px]:px-3 max-[1279px]:pt-2.5 max-[1279px]:pb-3 low:gap-2 low:pt-2 low:pb-2" data-testid="workspace">
      <InstallDialog
        language={installFor}
        onOpenChange={(open) => !open && setInstallFor(null)}
        onInstalled={(l) => {
          if (l !== language) void changeLanguage(l);
        }}
      />
      <Tour />
      <SolveHeader
        problem={p}
        solved={!inInterview && (solvedIn.data?.length ?? 0) > 0}
        focus={focus}
        onFocus={toggleFocus}
        layout={layout}
        onLayout={chooseLayout}
        language={language}
        allowed={allowed}
        missing={(l) => toolchains.get(l)?.present === false}
        onLanguage={(l) => void changeLanguage(l)}
        onInstall={(l) => setInstallFor(l === "sql" ? "python" : l)}
        script={scriptMode}
        onScript={setScriptMode}
        solvedIn={!inInterview && !inKata && !sqlProblem ? (solvedIn.data ?? []) : []}
        onSolveIn={(from, to) => {
          void navigate({ search: (prev) => ({ ...prev, compare: from }), replace: true });
          if (to !== language) void changeLanguage(to);
        }}
        busy={busy}
        running={judge.busy}
        ready={ready}
        onRun={() => void run()}
        onSubmit={aiView ? null : () => void submit()}
      />

      <PlacementBanner problemId={problemId} />
      <FollowupBar problem={p} />
      {session.doc && (
        <FixBanner problem={p} language={session.doc.lang} onReset={() => void session.resetToStarter(session.doc!.lang)} />
      )}
      {kataView && <KataBar view={kataView} problemId={problemId} outcome={judge.kata} />}
      {reviewMode && (
        <SlimBar role="status" data-testid="review-banner" icon={<RotateCcw />}>
          <span>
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
          </span>
          {reviewPassed && <SavedReflection problemId={problemId} />}
        </SlimBar>
      )}
      {session.doc && toolchains.get(session.doc.lang)?.present === false && (
        <SlimBar
          role="status"
          data-testid="language-missing"
          icon={<Download />}
          actions={
            <Button size="sm" onClick={() => setInstallFor(session.doc!.lang === "sql" ? "python" : session.doc!.lang)}>
              {t("install.install")}
            </Button>
          }
        >
          {session.doc.lang === "sql"
            ? t("sqlProblem.needsPython")
            : t("install.missingTitle", { language: t(`languages.${session.doc.lang}`) })}
        </SlimBar>
      )}

      <WideContext.Provider value={wide}>
        <DebugCaseContext.Provider value={debugCase}>
          <ShrinkContext.Provider value={shrinkCase}>
            <Panes
              handle={panes}
              layout={layout}
              saved={saved}
              onSizes={keep}
              problem={<ProblemPane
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
            />}
              editor={session.loadError ? (
                <div className="p-4">
                  <ErrorNotice error={session.loadError} />
                </div>
              ) : !session.doc ? (
                <Skeleton className="m-4 h-40" />
              ) : (
                <div className="flex h-full min-h-0 flex-col">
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
                    save={session.save}
                    snippets={(snippets.data ?? []).filter((x) => x.language === docLang)}
                    readOnly={dbg.active && !dbg.reference}
                    onFormat={() => {
                      if (editorView.current) formatDocument(editorView.current);
                    }}
                  />
                </div>)}
              results={(folded) => (<ResultsPane
                  problem={p}
                  folded={folded}
                  onNote={inKata || inInterview ? undefined : () => openText("notes")}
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
                        onOpenHints={() => openText("hints")}
                        onOpenEditorial={() => openText("editorial")}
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
                        program={program}
                      />
                    ) : null
                  }
                />)}
            />
          </ShrinkContext.Provider>
        </DebugCaseContext.Provider>
      </WideContext.Provider>
    </div>
  );
}
