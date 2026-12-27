// The map on Progress (ADR 0052): places by mouse and keyboard, the three ways to colour it,
// 2D, "Watch it grow", what rises after a visit, and the empty states.
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { JsonValue } from "@/bindings";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { heatmapDays } from "@/lib/progress";
import { monthWeeks } from "@/practice/heatmap";
import { gainedSince } from "./useMap";
import type { States } from "@/learn/states";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

const LEARNED = { "learn.viewed": ["bubble-sort", "insertion-sort"], "learn.watched_on": { "insertion-sort": "2026-12-01" } };
const saved = (fake: ReturnType<typeof setFakeApi>, key: string) => vi.mocked(fake.api.setSetting).mock.calls.filter((c) => c[0] === key);
const place = (id: string) => document.querySelector<HTMLElement>(`[data-place="${id}"]`)!;
const tiles = (id: string) => [...place(id).querySelectorAll<HTMLElement>("[data-state]")];
const open = async (path = "/progress") => {
  const app = renderApp(path);
  await waitFor(() => expect(place("sorting")).toBeInTheDocument());
  return app;
};

describe("The map on Progress", () => {
  useFakeApi();

  it("names every place with its count and opens one by keyboard; Escape goes back to it", async () => {
    setFakeApi({ settings: LEARNED });
    const { user } = await open();
    expect(place("sorting")).toHaveAccessibleName("Sorting: 2 of 3 topics learned");
    expect(screen.getByTestId("map-count")).toHaveTextContent(/^2 of \d+$/);
    for (const b of within(screen.getByTestId("map-places")).getAllByRole("button")) expect(b.tabIndex).toBe(0);

    place("sorting").focus();
    await user.keyboard("{Enter}");
    const side = screen.getByTestId("map-side");
    expect(within(side).getByRole("heading", { name: "Sorting" })).toBeInTheDocument();
    expect(place("sorting")).toHaveAttribute("aria-pressed", "true");
    // The list says in words what the colours say.
    expect(within(side).getByTestId("map-topic-bubble-sort")).toHaveTextContent("Bubble Sortsolved");
    expect(within(side).getByTestId("map-topic-insertion-sort")).toHaveTextContent("Insertion Sortwatched");
    expect(within(side).getByTestId("map-topic-quick-sort")).toHaveTextContent("Quick Sortnext");
    expect(within(side).getByTestId("map-topic-quick-sort").getAttribute("href")).toContain("quick-sort");
    expect(within(side).getByRole("link", { name: "Open Sorting in Learn" })).toHaveAttribute("href", "/learn/topics?subject=sorting");

    place("sorting").focus();
    await user.keyboard("{Escape}");
    expect(await screen.findByTestId("stat-solved")).toBeInTheDocument();
    await user.click(place("sorting"));
    await user.click(screen.getByRole("button", { name: "Back to the whole map" }));
    expect(await screen.findByTestId("stat-solved")).toBeInTheDocument();
  });

  it("remembers 2D and colours it three ways", async () => {
    const fake = setFakeApi({ settings: LEARNED, rustyTopics: ["bubble-sort"] });
    vi.mocked(fake.api.learnPaths).mockResolvedValue([{ id: "start-here", title: "Start here", blurb: "", topics: ["bubble-sort", "quick-sort"] }]);
    const { user } = await open();
    await user.click(within(screen.getByTestId("map")).getByRole("radio", { name: "2D" }));
    expect(fake.api.setSetting).toHaveBeenCalledWith("progress.map_view", "2d");
    expect(await screen.findByTestId("map-flat")).toBeInTheDocument();
    expect(place("sorting")).toHaveAccessibleName("Sorting: 2 of 3 topics learned");
    expect(tiles("sorting").map((x) => x.dataset.state)).toEqual(["rusty", "watched", "next"]);

    const faded = () => tiles("sorting").map((x) => x.className.includes("opacity-25"));
    expect(faded()).toEqual([false, false, false]);
    await user.click(screen.getByRole("radio", { name: "What gets rusty" }));
    expect(faded()).toEqual([false, true, true]);
    await user.click(screen.getByRole("radio", { name: "My path" }));
    expect(faded()).toEqual([false, true, false]);
  });

  it("grows from the first topic to today and never changes progress", async () => {
    const fake = setFakeApi({ settings: { ...LEARNED, "progress.map_view": "2d" } });
    const { user } = await open();
    const count = () => screen.getByTestId("map-count").textContent;
    const today = count();
    await user.click(screen.getByRole("button", { name: "Watch it grow" }));
    expect(count()).toMatch(/^0 of/);
    expect(tiles("sorting").map((x) => x.dataset.state)).toEqual(["to_come", "to_come", "to_come"]);
    await waitFor(() => expect(count()).toMatch(/^1 of/));
    expect(screen.getByTestId("map-moment")).toHaveTextContent("Bubble Sort");
    await waitFor(() => expect(count()).toBe(today));
    expect(await screen.findByRole("button", { name: "Watch it grow" })).toBeInTheDocument();
    expect(screen.getByTestId("map-moment")).toHaveTextContent("Today");

    // By hand: any moment, with its day when it is known.
    const slider = screen.getByRole("slider", { name: "How your map looked over time" });
    fireEvent.change(slider, { target: { value: "1" } });
    expect(tiles("sorting").map((x) => x.dataset.state)).toEqual(["solved", "to_come", "to_come"]);
    expect(screen.getByTestId("map-moment")).toHaveTextContent(/^Bubble Sort$/);
    fireEvent.change(slider, { target: { value: "2" } });
    expect(screen.getByTestId("map-moment")).toHaveTextContent("Today");
    for (const key of ["learn.viewed", "learn.watched_on", "learn.last", "learn.lessons"]) expect(saved(fake, key)).toEqual([]);
  });

  it("lets what was gained since the last visit rise once", async () => {
    const seen = { "bubble-sort": "watched", "insertion-sort": "watched", "quick-sort": "next" };
    const fake = setFakeApi({ settings: { ...LEARNED, "progress.map_view": "2d", "progress.map_seen": seen } });
    await open();
    await waitFor(() => expect(tiles("sorting")[0].dataset.state).toBe("watched"));
    await waitFor(() => expect(tiles("sorting")[0].dataset.state).toBe("solved"));
    expect(saved(fake, "progress.map_seen")).toEqual([["progress.map_seen", { ...seen, "bubble-sort": "solved" }]]);
  });

  it("shows the final state at once with reduced motion, and on the first visit", async () => {
    const seen = { "insertion-sort": "watched" };
    for (const settings of [{ "ui.motion": "reduced", "progress.map_seen": seen }, {}] as Record<string, JsonValue>[]) {
      setFakeApi({ settings: { ...LEARNED, "progress.map_view": "2d", ...settings } });
      const states: (string | undefined)[] = [];
      const mo = new MutationObserver(() => {
        const s = place("sorting") && tiles("sorting")[0]?.dataset.state;
        if (s) states.push(s);
      });
      mo.observe(document.body, { subtree: true, childList: true, attributes: true });
      const app = await open();
      await act(() => new Promise((r) => setTimeout(r, 50)));
      mo.disconnect();
      expect(new Set(states)).toEqual(new Set(["solved"]));
      app.unmount();
    }
  });

  it("knows what counts as a gain", () => {
    const states = new Map([["a", { topic: "a", state: "solved" }], ["b", { topic: "b", state: "rusty" }], ["c", { topic: "c", state: "next" }], ["d", { topic: "d", state: "watched" }]]) as unknown as States;
    expect(gainedSince({ a: "watched", b: "solved" }, states)).toEqual(["a", "d"]);
    expect(gainedSince({ a: "rusty", b: "rusty", d: "watched" }, states)).toEqual([]);
  });

  it("says how to begin when nothing is learned yet (Spanish)", async () => {
    setFakeApi({ settings: { ui_lang: "es" } });
    await open();
    expect(await within(await screen.findByTestId("map-empty")).findByRole("link")).toHaveAttribute("href", "/learn");
    expect(screen.queryByTestId("map-grow")).toBeNull();
    expect(screen.getByTestId("map-count")).toHaveTextContent(/^0 de \d+$/);
  });

  it("counts this week's focus rounds and the three commonest slips", async () => {
    const fake = setFakeApi();
    const now = Date.now(), row = { ended_at: now, work_min: 25, break_min: 5, summary: { touched: 0, solved: 0, katas: 0, plan_items: 0 } };
    fake.state.focusSessions = [{ ...row, started_at: now, cycles: 2 }, { ...row, started_at: now - 8 * 86_400_000, cycles: 5 }] as typeof fake.state.focusSessions;
    fake.state.journal = { failures: 10, tags: ["wa", "tle", "crash", "off_by_one"].map((tag, i) => ({ tag, count: 4 - i, recent: [] })) } as unknown as typeof fake.state.journal;
    await open();
    await waitFor(() => expect(screen.getByTestId("stat-focus")).toHaveTextContent("2 this week"));
    const slips = screen.getByTestId("slips");
    await waitFor(() => expect(within(slips).getAllByRole("listitem")).toHaveLength(3));
    expect(within(slips).getByRole("link", { name: "All mistakes" })).toHaveAttribute("href", "/progress?tab=mistakes");
  });
});

describe("The heatmap's months", () => {
  it("are never named closer than four weeks apart, whatever the day", () => {
    for (let d = 0; d < 366; d += 1) {
      const day = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      const at = monthWeeks(heatmapDays(day)).flatMap((x, i) => (x ? [i] : []));
      expect(at.length).toBeGreaterThanOrEqual(11);
      for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!, day).toBeGreaterThanOrEqual(4);
    }
  });
});
