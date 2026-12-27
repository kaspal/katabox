import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { greetingFor, relativeTime } from "@/pages/Home";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

/** The fake pack: two-sum (easy, solved), valid-brackets (easy, the default daily),
 * longest-window (medium, attempted), merge-meetings (hard). The start-here path is
 * bubble-sort (two-sum) → insertion-sort (no links) → quick-sort (two-sum, valid-brackets). */
const kinds = () => screen.getAllByTestId(/^session-item-/).map((li) => li.dataset.testid?.replace("session-item-", ""));

function brandNew(fake: ReturnType<typeof setFakeApi>) {
  const original = vi.mocked(fake.api.listProblems).getMockImplementation()!;
  vi.mocked(fake.api.listProblems).mockImplementation(async (f) => (await original(f)).map((p) => ({ ...p, status: null })));
}

describe("Home", () => {
  useFakeApi();
  afterEach(() => document.documentElement.classList.remove("reduce-motion"));

  it("shows what is solved, with counts per difficulty", async () => {
    renderApp("/");
    expect(await screen.findByTestId("solved-easy")).toHaveTextContent("1/2");
    expect(screen.getByTestId("solved-medium")).toHaveTextContent("0/1");
    expect(screen.getByTestId("solved-hard")).toHaveTextContent("0/1");
    expect(screen.getByTestId("solved-card")).toHaveTextContent("1 of 4");
    expect(screen.getByRole("list", { name: "Solved: 1 of 4 problems" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See your progress" })).toHaveAttribute("href", "/progress");
  });

  it("orders the session: continue, daily, kata, and starts the first open item", async () => {
    setFakeApi({
      continueItem: { problem_id: "longest-window", title: "Longest Window", language: "rust", updated_at: Date.now() - 5 * 60_000 },
    });
    renderApp("/");
    await screen.findByTestId("session-items");
    expect(kinds()).toEqual(["continue", "daily", "kata"]);
    const cont = screen.getByTestId("session-item-continue");
    expect(cont).toHaveTextContent("Continue: Longest Window");
    expect(cont).toHaveTextContent("Rust, edited 5 minutes ago");
    expect(cont).toHaveTextContent("5 min");
    expect(screen.getByTestId("session-progress")).toHaveTextContent("0 of 3 done");
    expect(screen.getByTestId("session-minutes")).toHaveTextContent("about 25 min");
    // 5 + 10 (easy daily) + 10 (kata) = 25 minutes.
    expect(screen.getByTestId("home-greeting")).toHaveTextContent("Ready for 25 minutes?");
    expect(screen.getByTestId("session-start")).toHaveAttribute("href", "/problems/longest-window");
    expect(screen.getByRole("link", { name: "Change" })).toHaveAttribute("href", "/settings?section=practice");
  });

  it("merges the daily with the path's next problem and badges it", async () => {
    const fake = setFakeApi();
    await fake.api.setSetting("learn.viewed", ["bubble-sort", "insertion-sort"]);
    renderApp("/");
    const daily = await screen.findByTestId("session-item-daily");
    await waitFor(() => expect(within(daily).getByTestId("on-path-badge")).toHaveTextContent("on your path"));
    expect(kinds()).toEqual(["daily", "kata"]);
    expect(screen.getAllByTestId("on-path-badge")).toHaveLength(1);
    expect(daily).toHaveTextContent("Valid BracketsDaily problem, on your path");
    expect(screen.getByTestId("path-node-quick-sort")).toHaveAttribute("data-state", "current");
  });

  it("hides what Settings → Practice turns off, and the row reflows", async () => {
    setFakeApi({ settings: { "practice.daily": false, "practice.rusty": false, "practice.review": false } });
    renderApp("/");
    expect(await screen.findByTestId("plan-card")).toBeInTheDocument();
    await screen.findByTestId("session-card");
    await waitFor(() => expect(screen.queryByTestId("session-item-daily")).toBeNull());
    expect(screen.queryByTestId("session-item-kata")).toBeNull();
    expect(screen.queryByTestId("review-card")).toBeNull();
    expect(screen.queryByTestId("rusty-card")).toBeNull();
    // Neither review nor rusty: no "Keep it fresh" either, and no gap.
    expect(screen.queryByTestId("keep-fresh")).toBeNull();
    expect(screen.getByTestId("home-cards").children).toHaveLength(3);
  });

  it("gives a brand-new user a first step: start here, an empty week, nothing solved", async () => {
    const fake = setFakeApi();
    brandNew(fake);
    renderApp("/");
    const start = await screen.findByTestId("session-item-start");
    await waitFor(() => expect(start).toHaveTextContent("Start here: Two Sum"));
    expect(kinds()[0]).toBe("start");
    expect(screen.getByTestId("session-start")).toHaveAttribute("href", "/problems/two-sum");
    expect(screen.getByText(/Start with the first step of your path/)).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Solved: 0 of 4 problems" })).toBeInTheDocument();
    const week = await screen.findByTestId("week-days");
    expect(week.querySelectorAll("[data-active]")).toHaveLength(0);
    expect(week.querySelectorAll("[data-today]")).toHaveLength(1);
    expect(screen.getByTestId("path-node-bubble-sort")).toHaveAttribute("data-state", "current");
    expect(screen.getByTestId("path-summary")).toHaveTextContent("0 of 3 done");
    expect(within(screen.getByTestId("path-card")).getByRole("heading", { name: "Start here" })).toBeInTheDocument();
    expect(screen.getByTestId("home-hero")).toHaveAttribute("data-topic", "bubble-sort");
    expect(screen.getByTestId("hero-kind")).toHaveTextContent("Next on your path, step 1 of 3");
  });

  it("links every path node to its topic, with a label", async () => {
    const fake = setFakeApi();
    await fake.api.setSetting("learn.viewed", ["bubble-sort"]);
    const { user } = renderApp("/");
    const done = await screen.findByRole("link", { name: "Bubble Sort: done" });
    expect(done).toHaveAttribute("href", "/learn/sorting/bubble-sort");
    const current = screen.getByTestId("path-node-insertion-sort");
    expect(current).toHaveAttribute("aria-current", "step");
    expect(current).toHaveAccessibleName("Insertion Sort: current step, 0 of 0 linked problems solved");
    expect(screen.getByRole("link", { name: "Quick Sort: step 3" })).toHaveAttribute("href", "/learn/sorting/quick-sort");
    await user.click(current);
    expect(await screen.findByRole("heading", { name: "Insertion Sort" })).toBeInTheDocument();
  });

  it("moves at most one picture, and none under reduced motion", async () => {
    const { user, unmount } = renderApp("/");
    const hero = within(await screen.findByTestId("home-hero"));
    await waitFor(() => expect(hero.getByTestId("showcase")).toHaveAttribute("data-playing"));
    // Over a step of the path its picture moves and the large one waits.
    await user.hover(screen.getByTestId("path-node-insertion-sort"));
    await waitFor(() => expect(within(screen.getByTestId("path-node-insertion-sort")).getByTestId("topic-thumb")).toHaveAttribute("data-playing"));
    await waitFor(() => expect(hero.getByTestId("showcase")).not.toHaveAttribute("data-playing"));
    expect(document.querySelectorAll("[data-playing]")).toHaveLength(1);
    unmount();
    // Settings → Appearance → Motion: reduced (the class on <html>).
    setFakeApi({ settings: { "ui.motion": "reduced" } });
    const again = renderApp("/");
    await waitFor(() => expect(document.documentElement).toHaveClass("reduce-motion"));
    await waitFor(() => expect(Number(screen.getByTestId("showcase").dataset.step)).toBeGreaterThan(1));
    await again.user.hover(screen.getByTestId("path-node-insertion-sort"));
    expect(document.querySelectorAll("[data-playing]")).toHaveLength(0);
  });

  it("the large picture leads to the topic, then to its problem, then to something new", async () => {
    const fake = setFakeApi();
    const first = renderApp("/");
    let hero = within(await screen.findByTestId("home-hero"));
    expect(await hero.findByRole("link", { name: "Watch, 4 min" })).toHaveAttribute("href", "/learn/sorting/bubble-sort");
    first.unmount();
    // Quick Sort is watched; Valid Brackets is still to solve.
    await fake.api.setSetting("learn.viewed", ["bubble-sort", "insertion-sort", "quick-sort"]);
    const original = vi.mocked(fake.api.listProblems).getMockImplementation()!;
    vi.mocked(fake.api.listProblems).mockImplementation(async (f) => (await original(f)).map((p) => (p.id === "two-sum" ? { ...p, status: null } : p)));
    await fake.api.setSetting("practice.homePath", "start-here");
    const second = renderApp("/");
    hero = within(await screen.findByTestId("home-hero"));
    expect(await hero.findByText(/You watched it\. Now solve Two Sum/)).toBeInTheDocument();
    expect(hero.getByRole("link", { name: "Go to the problem" })).toHaveAttribute("href", "/problems/two-sum");
    expect(hero.getByRole("link", { name: "Watch again" })).toBeInTheDocument();
    second.unmount();
    vi.mocked(fake.api.listProblems).mockImplementation(original);
    renderApp("/");
    await waitFor(() => expect(screen.getByTestId("path-summary")).toHaveTextContent("3 of 3 done, path complete"));
    expect(await screen.findByTestId("hero-kind")).toHaveTextContent("You finished Start here.");
  });

  it("says when today is done, and opens Search", async () => {
    setFakeApi({ settings: { "practice.rusty": false, "learn.viewed": ["bubble-sort", "insertion-sort", "quick-sort"] }, daily: { id: "two-sum", solved: true } });
    const { user } = renderApp("/");
    expect(await screen.findByText("Everything for today is done. Nice work.")).toBeInTheDocument();
    expect(screen.getByTestId("home-greeting")).toHaveTextContent("All done for today.");
    expect(screen.queryByTestId("session-start")).toBeNull();
    expect(within(screen.getByTestId("session-item-daily")).getByText("Done")).toBeInTheDocument();
    await user.click(screen.getByTestId("home-search"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("puts a review off or takes it out, and follows a changed path", async () => {
    const fake = setFakeApi({ reviewsDue: ["two-sum", "valid-brackets"] });
    vi.mocked(fake.api.learnPaths).mockResolvedValue([
      { id: "start-here", title: "Start here", blurb: "", topics: ["bubble-sort", "quick-sort"] },
      { id: "other", title: "Other path", blurb: "", topics: ["insertion-sort"] },
    ]);
    const { user } = renderApp("/");
    const card = await screen.findByTestId("review-card");
    expect(await within(card).findByText("2 reviews due")).toBeInTheDocument();
    expect(within(card).getByRole("link", { name: "Review now" }).getAttribute("href")).toMatch(/review=true/);
    await user.click(within(card).getByRole("button", { name: "More review actions" }));
    await user.click(await screen.findByRole("menuitem", { name: /^Remove.*: Two Sum$/ }));
    await waitFor(() => expect(fake.state.reviews.has("two-sum")).toBe(false));
    await user.click(screen.getByTestId("change-path"));
    await user.click(await screen.findByRole("menuitemradio", { name: "Other path" }));
    await waitFor(() => expect(screen.getByTestId("home-hero")).toHaveAttribute("data-topic", "insertion-sort"));
    expect(screen.getByRole("link", { name: "See the whole map" })).toHaveAttribute("href", "/progress?tab=overview");
  });

  it("offers an unwatched step without problems in the session, and Watch next does not repeat it", async () => {
    const fake = setFakeApi();
    // Bubble Sort links only two-sum (solved); Quick Sort, viewed last, also links
    // valid-brackets; Insertion Sort (current) has no linked problems.
    await fake.api.setSetting("learn.viewed", ["bubble-sort", "quick-sort"]);
    renderApp("/");
    const watch = await screen.findByTestId("session-item-watch");
    expect(watch).toHaveTextContent("Watch Insertion SortNext on your path");
    expect(within(watch).getByRole("link")).toHaveAttribute("href", "/learn/sorting/insertion-sort");
    const review = await screen.findByTestId("watch-review");
    expect(screen.queryByTestId("watch-path")).toBeNull();
    expect(within(screen.getByTestId("watch-next")).queryByRole("link", { name: "Insertion Sort" })).toBeNull();
    expect(within(review).getByRole("link", { name: "Quick Sort" })).toHaveAttribute("href", "/learn/sorting/quick-sort");
    expect(within(review).getByRole("link", { name: "Valid Brackets" })).toHaveAttribute("href", "/problems/valid-brackets");
  });

  it("greets by the time of day", () => {
    expect([5, 11, 12, 17, 18, 23].map(greetingFor)).toEqual([
      "morning",
      "morning",
      "afternoon",
      "afternoon",
      "evening",
      "evening",
    ]);
  });

  it("formats relative times in the UI language", () => {
    const now = 1_000_000_000_000;
    expect(relativeTime(now - 2 * 3600_000, "en", now)).toBe("2 hours ago");
    expect(relativeTime(now - 2 * 3600_000, "es", now)).toBe("hace 2 horas");
    expect(relativeTime(now, "en", now)).toBe("now");
  });
});
