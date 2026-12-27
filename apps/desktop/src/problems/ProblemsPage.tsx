// Practice → Problems (ADR 0052; mockup A2): every problem in one list, the chosen one beside it
// with its example as a picture. The filters live in the address, so Back restores them.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, getRouteApi, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowUpDown, Dices, ListChecks, PencilLine, Search, SlidersHorizontal, X } from "lucide-react";
import type { Difficulty, ProblemSummary } from "@/bindings";
import { type LibrarySearch, type SortKey, SORT_KEYS } from "@/app/router";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card, Chip, Page } from "@/components/parts";
import { PatternLearnLinks } from "@/components/PatternLearnLinks";
import { useAssistedSet } from "@/components/AssistedLabel";
import { usePatternLabel, useTagLabel } from "@/components/Semantic";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProblems } from "@/lib/queries";
import { ListsView } from "@/practice/ListsView";
import { ProblemList } from "./ProblemList";
import { ProblemPreview } from "./ProblemPreview";
import { useProblemFacts } from "./facts";

const route = getRouteApi("/library");
const ANY = "__any";
const DIFFICULTY_ORDER: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
const HEAD = "h-12 max-[1399px]:gap-2 max-[1399px]:px-4 low:h-10";
const CHIP = "max-[1399px]:px-3 low:h-9";
const MENU = "h-11 bg-chip max-[1399px]:px-3 low:h-9 max-[1399px]:[&_svg]:hidden";
/** How long the list rests on a problem before its picture is drawn. */
const REST_MS = 140;

function sortProblems(list: ProblemSummary[], sort: SortKey, desc: boolean, label: (p: string) => string) {
  const key = (p: ProblemSummary): string | number =>
    ({ title: () => p.title.toLocaleLowerCase(), difficulty: () => DIFFICULTY_ORDER[p.difficulty], pattern: () => label(p.pattern).toLocaleLowerCase(), rank: () => p.rank })[sort]();
  return [...list].sort((a, b) => {
    const x = key(a), y = key(b), c = x < y ? -1 : x > y ? 1 : a.id.localeCompare(b.id);
    return desc ? -c : c;
  });
}

function useRested(id: string | undefined): string | undefined {
  const [rested, setRested] = useState(id);
  useEffect(() => {
    if (id === rested) return;
    const timer = window.setTimeout(() => setRested(id), rested === undefined ? 0 : REST_MS);
    return () => window.clearTimeout(timer);
  }, [id, rested]);
  return rested;
}

export function ProblemsPage() {
  const { t, i18n } = useTranslation();
  const search = route.useSearch();
  const navigate = useNavigate({ from: "/library" });
  const patternLabel = usePatternLabel(), tagLabel = useTagLabel();
  const facts = useProblemFacts(), assisted = useAssistedSet();
  const setSearch = (patch: Partial<LibrarySearch>) => void navigate({ search: (prev) => ({ ...prev, ...patch }), replace: true });

  // Debounced free-text search (FTS in Rust).
  const [query, setQuery] = useState(search.q ?? "");
  useEffect(() => setQuery(search.q ?? ""), [search.q]);
  useEffect(() => {
    const id = window.setTimeout(() => {
      if ((search.q ?? "") !== query.trim()) setSearch({ q: query.trim() || undefined });
    }, 200);
    return () => window.clearTimeout(id);
  }, [query]);

  const { status } = search;
  const all = useProblems();
  const filtered = useProblems({
    difficulty: search.difficulty ?? null,
    status: status === "unsolved" || status === "rusty" ? null : (status ?? null),
    pattern: search.pattern ?? null,
    tag: search.tag ?? null,
    mode: search.mode ?? null,
    query: search.q ?? null,
  });
  const patterns = useMemo(() => [...new Set((all.data ?? []).map((p) => p.pattern))].sort(), [all.data]);
  const tags = useMemo(() => [...new Set((all.data ?? []).flatMap((p) => p.tags))], [all.data]);
  const sort = search.sort ?? "rank", desc = search.desc ?? false;
  const rows = useMemo(() => {
    const kept = (filtered.data ?? [])
      .filter((p) => !search.kind || p.fix === (search.kind === "fix"))
      .filter((p) => !search.source || (p.pack !== null) === (search.source === "packs"))
      .filter((p) => status !== "unsolved" || p.status !== "solved")
      .filter((p) => status !== "rusty" || facts.rusty.has(p.id));
    return sortProblems(kept, sort, desc, patternLabel);
  }, [filtered.data, sort, desc, search.kind, search.source, status, facts.rusty, i18n.language]);

  const [chosen, setChosen] = useState<string>();
  const active = Math.max(0, rows.findIndex((p) => p.id === chosen));
  const problem = rows[active] as ProblemSummary | undefined;
  const rested = useRested(problem?.id);
  const open = (p: ProblemSummary) => void navigate({ to: "/problems/$problemId", params: { problemId: p.id } });

  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable=true]");
      if (e.key !== "/" || typing) return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (search.view === "lists")
    return (
      <Page
        title={t("problems.lists")}
        actions={
          <Button variant="secondary" size="lg" onClick={() => setSearch({ view: undefined, list: undefined })}>
            <ArrowLeft aria-hidden />
            {t("problems.all")}
          </Button>
        }
      >
        <ListsView openId={search.list} onOpen={(id) => setSearch({ list: id })} />
      </Page>
    );

  const clear = () => {
    setQuery("");
    void navigate({ search: { sort: search.sort, desc: search.desc }, replace: true });
  };
  const hasFilters = Boolean(search.q || search.difficulty || status || search.pattern || search.tag || search.mode || search.kind || search.source);
  const toggle = <K extends "difficulty" | "mode" | "kind" | "status">(key: K, value: LibrarySearch[K]) => (
    { on: search[key] === value, onClick: () => setSearch({ [key]: search[key] === value ? undefined : value }) }
  );
  const quick = Boolean(search.difficulty || search.mode === "sql" || search.kind === "fix" || status === "unsolved" || status === "rusty");
  // The filters without a chip of their own above.
  const others: [key: keyof LibrarySearch, label: string][] = [];
  if (search.pattern) others.push(["pattern", patternLabel(search.pattern)]);
  if (search.tag) others.push(["tag", tagLabel(search.tag)]);
  if (search.mode && search.mode !== "sql") others.push(["mode", t(`mode.${search.mode}`)]);
  if (search.kind === "solve") others.push(["kind", t("problems.write_it")]);
  if (search.source) others.push(["source", t(`packs.source.${search.source}`)]);
  if (status && status !== "unsolved" && status !== "rusty") others.push(["status", t(`status.${status}`)]);
  const unsolved = rows.filter((p) => p.status !== "solved");
  const total = all.data?.length;
  const more = others.filter(([key]) => key !== "pattern" && key !== "tag").length;

  return (
    <Page
      fill
      className="gap-4 pb-6"
      title={t("library.title")}
      actions={
        <>
          <span className="text-muted-foreground tabular-nums" aria-live="polite">
            {filtered.data ? t("library.count", { count: rows.length }) : t("common.loading")}
          </span>
          <div className="relative w-80 max-w-full max-[1399px]:w-64 narrow:w-56">
            <Search aria-hidden className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              type="search"
              aria-label={t("library.search")}
              placeholder={total === undefined ? t("library.search") : t("problems.search", { count: total })}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              // From the words to what they found: the list has the arrow keys and Enter.
              onKeyDown={(e) => {
                if (e.key !== "ArrowDown") return;
                e.preventDefault();
                if ((search.q ?? "") !== query.trim()) setSearch({ q: query.trim() || undefined });
                document.querySelector<HTMLElement>("#main [role=grid]")?.focus();
              }}
              className="peer h-12 pl-10 low:h-10"
            />
            <kbd aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md bg-chip px-2 py-0.5 text-[13px] text-muted-foreground peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden narrow:hidden">
              /
            </kbd>
          </div>
          <Button
            variant="secondary"
            size="lg"
            className={HEAD}
            disabled={unsolved.length === 0}
            title={t("problems.surprise_hint")}
            onClick={() => open(unsolved[Math.floor(Math.random() * unsolved.length)])}
            data-testid="surprise"
          >
            <Dices aria-hidden />
            {t("problems.surprise")}
          </Button>
          <Button variant="secondary" size="lg" className={HEAD} onClick={() => setSearch({ view: "lists", list: undefined })} data-testid="your-lists">
            <ListChecks aria-hidden />
            {t("problems.lists")}
          </Button>
          <Button asChild variant="secondary" size="lg" className={HEAD}>
            <Link to="/create">
              <PencilLine aria-hidden />
              {t("problems.write_own")}
            </Link>
          </Button>
        </>
      }
    >
      <div className="flex flex-none flex-wrap items-center gap-2 low:gap-1.5" role="group" aria-label={t("problems.filters")} data-testid="problem-filters">
        <Chip
          on={!quick}
          className={CHIP}
          onClick={() =>
            setSearch({
              difficulty: undefined,
              ...(search.mode === "sql" && { mode: undefined }),
              ...(search.kind === "fix" && { kind: undefined }),
              ...((status === "unsolved" || status === "rusty") && { status: undefined }),
            })
          }
        >
          {t("problems.any")}
        </Chip>
        {(["easy", "medium", "hard"] as const).map((d) => (
          <Chip key={d} className={CHIP} {...toggle("difficulty", d)}>
            {t(`difficulty.${d}`)}
          </Chip>
        ))}
        <Chip className={CHIP} {...toggle("mode", "sql")}>{t("mode.sql")}</Chip>
        <Chip className={CHIP} {...toggle("kind", "fix")}>{t("fix.kind.fix")}</Chip>
        <Chip className={CHIP} {...toggle("status", "unsolved")}>{t("problems.not_solved")}</Chip>
        <Chip className={CHIP} title={t("problems.rusty_hint")} {...toggle("status", "rusty")}>{t("problems.rusty")}</Chip>
        <span className="flex-1" />
        <FilterSelect label={t("pattern.label")} anyLabel={t("pattern.any")} value={search.pattern} options={patterns.map((p): [string, string] => [p, patternLabel(p)]).sort((a, b) => a[1].localeCompare(b[1], i18n.language))} onChange={(v) => setSearch({ pattern: v })} />
        <FilterSelect label={t("tag.label")} anyLabel={t("tag.any")} value={search.tag} options={tags.map((x): [string, string] => [x, tagLabel(x)]).sort((a, b) => a[1].localeCompare(b[1], i18n.language))} onChange={(v) => setSearch({ tag: v })} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className={MENU} data-testid="more-filters">
              <SlidersHorizontal aria-hidden />
              {more > 0 ? t("problems.more_on", { count: more }) : t("problems.more")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="grid w-[440px] max-w-[90vw] grid-cols-2 gap-x-4 p-3">
            <div>
              <Choice label={t("mode.label")} value={search.mode} options={(["function", "program", "sql"] as const).map((m) => [m, t(`mode.${m}`)])} any={t("problems.every")} onChange={(v) => setSearch({ mode: v as LibrarySearch["mode"] })} />
              <DropdownMenuSeparator />
              <Choice label={t("fix.kindLabel")} value={search.kind} options={[["solve", t("problems.write_it")], ["fix", t("fix.kind.fix")]]} any={t("problems.every")} onChange={(v) => setSearch({ kind: v as LibrarySearch["kind"] })} />
            </div>
            <div>
              <Choice label={t("status.label")} value={status} options={[["unsolved", t("problems.not_solved")], ...(["todo", "attempted", "solved"] as const).map((s): [string, string] => [s, t(`status.${s}`)]), ["rusty", t("problems.rusty")]]} any={t("problems.every")} onChange={(v) => setSearch({ status: v as LibrarySearch["status"] })} />
              {all.data?.some((p) => p.pack !== null) && (
                <>
                  <DropdownMenuSeparator />
                  <Choice label={t("packs.sourceLabel")} value={search.source} options={(["builtin", "packs"] as const).map((k) => [k, t(`packs.source.${k}`)])} any={t("problems.every")} onChange={(v) => setSearch({ source: v as LibrarySearch["source"] })} />
                </>
              )}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className={MENU} data-testid="sort">
              <ArrowUpDown aria-hidden />
              {t("problems.sort", { by: t(`problems.sort_by.${sort}`) })}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-52">
            <DropdownMenuLabel>{t("problems.sort_label")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSearch({ sort: v === "rank" ? undefined : (v as SortKey) })}>
              {SORT_KEYS.map((k) => (
                <DropdownMenuRadioItem key={k} value={k}>
                  {t(`problems.sort_by.${k}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup value={desc ? "down" : "up"} onValueChange={(v) => setSearch({ desc: v === "down" || undefined })}>
              <DropdownMenuRadioItem value="up">{t("problems.up")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="down">{t("problems.down")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {(others.length > 0 || search.q) && (
        <div className="-mt-1 flex flex-none flex-wrap items-center gap-2" data-testid="active-filters">
          {others.map(([key, label]) => (
            <Button key={key} variant="outline" size="sm" className="gap-1.5 rounded-full bg-accent-soft" aria-label={t("problems.remove", { filter: label })} onClick={() => setSearch({ [key]: undefined })}>
              {label}
              <X aria-hidden />
            </Button>
          ))}
          <Button variant="ghost" size="sm" onClick={clear}>
            {t("library.clear")}
          </Button>
        </div>
      )}
      {search.pattern && <PatternLearnLinks pattern={search.pattern} className="-mt-1 flex-none" />}

      {filtered.error ? (
        <ErrorNotice error={filtered.error} onRetry={() => void filtered.refetch()} />
      ) : (
        <div className={`grid min-h-0 flex-1 gap-5 narrow:gap-3 ${rows.length > 0 || filtered.isPending ? "grid-cols-[minmax(0,1fr)_minmax(0,.95fr)]" : "grid-cols-1"}`}>
          <Card as="div" className="flex min-h-0 min-w-0 flex-col p-2.5 narrow:p-1.5">
            <ProblemList
              rows={rows}
              loading={filtered.isPending || (status === "rusty" && facts.pending)}
              active={active}
              onActive={(k) => setChosen(rows[k].id)}
              onOpen={open}
              best={facts.best}
              assisted={assisted}
              sort={sort}
              desc={desc}
              empty={status === "rusty" ? t("problems.none_rusty") : t("library.empty")}
              onClear={hasFilters ? clear : undefined}
            />
          </Card>
          {problem && (
            <Card as="aside" aria-label={t("problems.preview")} className="min-h-0 min-w-0 overflow-hidden">
              <ProblemPreview key={problem.id} problem={problem} resting={rested === problem.id} assisted={assisted.has(problem.id)} />
            </Card>
          )}
        </div>
      )}
    </Page>
  );
}

function FilterSelect({ label, anyLabel, value, options, onChange }: { label: string; anyLabel: string; value: string | undefined; options: [string, string][]; onChange: (v: string | undefined) => void }) {
  return (
    <Select value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? undefined : v)}>
      <SelectTrigger aria-label={label} className="data-[size=default]:h-11 max-[1399px]:px-3 low:data-[size=default]:h-9">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ANY}>{anyLabel}</SelectItem>
        {options.map(([v, text]) => (
          <SelectItem key={v} value={v}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Choice({ label, value, options, any, onChange }: { label: string; value: string | undefined; options: [string, string][]; any: string; onChange: (v: string | undefined) => void }) {
  return (
    <DropdownMenuRadioGroup value={value ?? ANY} onValueChange={(v) => onChange(v === ANY ? undefined : v)} aria-label={label}>
      <DropdownMenuLabel>{label}</DropdownMenuLabel>
      {[[ANY, any], ...options].map(([v, text]) => (
        <DropdownMenuRadioItem key={v} value={v}>
          {text}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  );
}
