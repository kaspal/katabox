// The map itself (ADR 0052; mockups N9): the places on the canvas or as cards, a button over
// each, the ways to colour it and "Watch it grow". It reads; it never changes progress.
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Check, ChevronRight, Minus, Pause, Play, type LucideIcon } from "lucide-react";
import type { JsonValue, TopicProgress } from "@/bindings";
import { ErrorNotice } from "@/components/ErrorNotice";
import { Card } from "@/components/parts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ViewSwitch } from "@/learn/canvas/ViewSwitch";
import type { TopicView } from "@/learn/canvas/useTopicView";
import { useSetting } from "@/lib/settings";
import { cn } from "@/lib/utils";
import { formatDay } from "@/practice/shared";
import { boxOfPane } from "./pane";
import { LENSES, placesOf, type Lens, type MapData } from "./useMap";
import { worldOf, type Place } from "./world";

const MapCanvas = lazy(() => import("./MapCanvas"));

/** The colour of a state, the same on the map, in the key and in the list beside it. */
export const TINT: Record<TopicProgress, string> = {
  to_come: "var(--fam-sand-base)",
  watched: "var(--fam-blue-base)",
  next: "var(--fam-yellow-base)",
  rusty: "var(--fam-orange-base)",
  solved: "var(--fam-green-base)",
};
/** What each state shows besides its colour; a place still to come is only an outline. */
const SIGN: Partial<Record<TopicProgress, LucideIcon>> = { solved: Check, rusty: Minus, next: ChevronRight };
export function Tint({ state, className }: { state: TopicProgress; className?: string }) {
  const Sign = SIGN[state];
  return (
    <i
      aria-hidden
      className={cn("grid size-[14px] flex-none place-items-center rounded-[4px] border-[1.5px] text-on-fam hc:border-foreground!", className)}
      style={{ background: state === "to_come" ? "transparent" : TINT[state], borderColor: TINT[state].replace("-base", "-mark") }}
      data-state={state}
    >
      {Sign && <Sign className="size-full" strokeWidth={4} />}
    </i>
  );
}
const OF_LENS: Record<Lens, TopicProgress> = { know: "solved", rusty: "rusty", path: "watched" };
const KEY: readonly TopicProgress[] = ["solved", "rusty", "watched", "next", "to_come"];
const parseView = (v: JsonValue | null): TopicView | undefined => (v === "iso" || v === "2d" ? v : undefined);
/** The whole growth in about this long; one topic takes at most half a second. */
const GROW_MS = 18_000, MOST_MS = 520, LEAST_MS = 150;

export function MapPane({ map, at, onAt, lit, className }: { map: MapData; at: string | null; onAt: (id: string | null) => void; /** The topic pointed at in the list. */ lit: string | null; className?: string }) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useSetting<TopicView>("progress.map_view", "iso", parseView, { mirror: true });
  const [lens, setLens] = useState<Lens>("know");
  // How many topics are shown; null is today.
  const [upto, setUpto] = useState<number | null>(null), [growing, setGrowing] = useState(false);
  const n = map.order.length, shown = upto ?? n;
  useEffect(() => {
    if (!growing) return;
    const timer = window.setTimeout(() => {
      if (shown + 1 >= n) {
        setGrowing(false);
        setUpto(null);
      } else setUpto(shown + 1);
    }, Math.min(MOST_MS, Math.max(LEAST_MS, GROW_MS / Math.max(1, n))));
    return () => window.clearTimeout(timer);
  }, [growing, shown, n]);
  const grow = () => {
    if (growing) return setGrowing(false);
    setLens("know");
    onAt(null);
    if (upto === null) setUpto(0);
    setGrowing(true);
  };
  const seek = (k: number) => {
    setGrowing(false);
    setUpto(k >= n ? null : k);
  };

  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1008, h: 632 });
  useLayoutEffect(() => {
    const el = box.current!;
    const read = () => el.clientWidth && setSize((was) => (was.w === el.clientWidth && was.h === el.clientHeight ? was : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const { wide, view: room } = useMemo(() => boxOfPane(size.w, size.h), [size]);

  const places = useMemo(() => placesOf(map, { lens, upto, lit }), [map, lens, upto, lit]);
  const newest = upto ? map.order[upto - 1] : undefined;
  const call = useMemo(
    () => (upto === null && map.next && lens !== "rusty" && !map.before ? { topic: map.next.id, text: t("progress.map.here") } : null),
    [upto, map.next, map.before, lens, t],
  );
  const world = useMemo(() => worldOf(places, room, at, call), [places, room, at, call]);
  const day = newest ? (map.states.get(newest.id)?.watched_on ?? null) : null;

  // Back on the whole map, focus is on the place it came from.
  const was = useRef<string | null>(null);
  useEffect(() => {
    if (at === null && was.current && (document.activeElement === document.body || !document.activeElement)) box.current?.querySelector<HTMLElement>(`[data-place="${was.current}"]`)?.focus();
    was.current = at;
  }, [at]);

  const label = (p: Place) => {
    const [done, total] = p.count.split("/").map(Number);
    return `${p.name}: ${t("progress.map.learned", { done, count: total })}`;
  };
  return (
    <Card
      aria-label={t("progress.map.title")}
      className={cn("relative overflow-hidden", className, view === "2d" && "max-[1179px]:h-[610px]")}
      data-testid="map"
      onKeyDown={(e) => {
        if (e.key !== "Escape" || at === null) return;
        e.stopPropagation();
        onAt(null);
      }}
    >
      <div ref={box} className="absolute inset-0">
        {map.error ? (
          <div className="p-6">
            <ErrorNotice error={map.error} onRetry={map.retry} />
          </div>
        ) : map.pending || !world ? (
          <Skeleton className="absolute inset-0 rounded-none" />
        ) : view === "iso" ? (
          <>
            <Suspense fallback={null}>
              <MapCanvas scene={world.scene} pad={room.pad} near={at !== null} />
            </Suspense>
            <ul data-testid="map-places">
              {places.map((p, i) => {
                const r = world.spots[i]!, x0 = Math.max(0, r.x), y0 = Math.max(0, r.y), w = Math.min(size.w, r.x + r.w) - x0, h = Math.min(size.h, r.y + r.h) - y0;
                // Near one place, only what can still be seen of the others can be chosen.
                if (at !== null && at !== p.id && (w < 40 || h < 40)) return null;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      aria-label={label(p)}
                      aria-pressed={at === p.id}
                      title={at !== null && at !== p.id ? p.name : undefined}
                      onClick={() => onAt(at === p.id ? null : p.id)}
                      className="absolute rounded-xl hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring"
                      style={{ left: x0, top: y0, width: w, height: h }}
                      data-place={p.id}
                      data-overlap-ok
                    />
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <ul className="absolute grid content-start gap-2 overflow-y-auto" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${wide && size.h > 590 ? 158 : 134}px, 1fr))`, inset: `${wide ? 72 : 122}px 18px ${room.pad[2]}px ${room.pad[3]}px` }} data-testid="map-flat" data-scroll-ok>
            {places.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  aria-label={label(p)}
                  aria-pressed={at === p.id}
                  onClick={() => onAt(at === p.id ? null : p.id)}
                  className={cn("flex h-full w-full flex-col gap-1.5 rounded-xl border border-card-line bg-accent px-3 py-2.5 text-left hover:bg-chip", at === p.id && "ring-2 ring-primary ring-inset")}
                  data-place={p.id}
                >
                  <span aria-hidden className="flex flex-wrap gap-1">
                    {p.topics.map((x) => (
                      <Tint key={x.id} state={x.state} className={cn("rounded-[3px]", x.dim && "opacity-25", (x.lit || (x.state === "next" && !x.dim)) && "ring-2 ring-foreground")} />
                    ))}
                  </span>
                  <span className="mt-auto leading-tight font-semibold">
                    {p.name} <span className="font-mono text-[13px] font-normal text-muted-foreground">{p.count}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div
        className={cn(
          "pointer-events-none absolute",
          wide ? "top-3 left-3 flex w-[194px] flex-col rounded-[20px] border border-transparent p-1.5 pb-3" : "inset-x-0 top-0 px-3 pt-3.5 pb-1",
          // Close to one place its neighbours may lie behind the controls.
          at !== null && view === "iso" && (wide ? "border-card-line bg-float" : "bg-float"),
        )}
      >
        <p className="px-2 text-[34px] leading-[1.1] font-[780] tracking-[-0.02em] whitespace-nowrap tabular-nums narrow:text-[28px]" data-testid="map-count">
          {t("progress.map.of", { done: shown, total: map.total })}
        </p>
        <p className="mt-0.5 px-2 leading-snug text-muted-foreground">
          {t(upto === null ? "progress.map.learnedLabel" : "progress.map.then")}
        </p>
        <div role="radiogroup" aria-label={t("progress.map.lens.label")} className={cn("pointer-events-auto flex gap-1", wide ? "mt-3 flex-col" : "mt-1.5 w-fit")} data-testid="map-lens">
          {LENSES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={lens === l}
              onClick={() => setLens(l)}
              className={cn("flex items-center gap-2.5 rounded-[13px] px-3 text-left font-semibold whitespace-nowrap hover:bg-chip", wide ? "h-[42px]" : "h-9", lens === l && "bg-chip hc:ring-2 hc:ring-ring hc:ring-inset")}
            >
              <Tint state={OF_LENS[l]} />
              {t(`progress.map.lens.${l}`)}
            </button>
          ))}
        </div>
        {wide && size.h >= 470 && (
          <ul className="mt-3 flex flex-col gap-1.5 px-3 text-[13px] text-muted-foreground" aria-label={t("progress.map.key")} data-testid="map-key">
            {KEY.map((s) => (
              <li key={s} className="flex items-center gap-2.5">
                <Tint state={s} className="size-3 rounded-[3px]" />
                {t(`progress.map.state.${s}`)}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={cn("absolute", wide ? "top-[18px] right-[18px]" : "top-3.5 right-3.5")}>
        <ViewSwitch view={view} onView={setView} />
      </div>

      {n > 0 ? (
        <div role="group" aria-label={t("progress.map.grow")} className="absolute inset-x-[18px] bottom-4 flex h-[62px] items-center gap-3.5 rounded-[20px] border border-card-line bg-float px-2.5" data-testid="map-grow">
          <Button variant="secondary" className="h-11 bg-pick px-[18px] text-pick-foreground hover:bg-pick/90" onClick={grow}>
            {growing ? <Pause aria-hidden /> : <Play aria-hidden />}
            {t(growing ? "progress.map.pause" : "progress.map.grow")}
          </Button>
          <span className="flex-none text-[13px] text-muted-foreground max-[1000px]:hidden">{t("progress.map.first")}</span>
          <input
            type="range"
            aria-label={t("progress.map.slider")}
            aria-valuetext={upto === null ? t("progress.map.today") : t("progress.map.of", { done: shown, total: map.total })}
            min={0}
            max={n}
            value={shown}
            onChange={(e) => seek(Number(e.target.value))}
            className="h-11 min-w-0 flex-1 cursor-pointer accent-primary"
          />
          {/* As the map grows: the topic just watched, and its day when it is known. */}
          <span className="max-w-[40%] flex-none pr-1.5 text-right text-[13px] leading-tight text-muted-foreground" data-testid="map-moment">
            {upto === null ? t("progress.map.today") : newest ? <span className="font-semibold text-foreground">{newest.title}</span> : null}
            {day && <span className="block">{formatDay(day, i18n.language)}</span>}
          </span>
        </div>
      ) : (
        !map.pending &&
        !map.error && (
          <p className="absolute inset-x-[18px] bottom-4 flex min-h-[62px] flex-wrap items-center gap-x-3 rounded-[20px] border border-card-line bg-float px-5" data-testid="map-empty">
            <span className="text-muted-foreground">{t("progress.map.none")}</span>
            <Link to="/learn" className="inline-flex min-h-8 items-center font-semibold text-link hover:underline">
              {t("progress.map.toLearn")}
            </Link>
          </p>
        )
      )}
    </Card>
  );
}
