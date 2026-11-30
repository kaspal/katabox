// katabox:// links (ADR 0044): the shell subscribes once and opens what Rust sends.
import { describe, expect, it, vi } from "vitest";
import { act, waitFor } from "@testing-library/react";
import { renderApp } from "@/test/renderApp";
import { useFakeApi } from "@/test/mockApi";
import { linkPath } from "./links";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

describe("katabox:// links", () => {
  const fake = useFakeApi();

  it("maps each accepted shape to its page", () => {
    expect(linkPath({ kind: "learn", subject: "searching", topic: "binary-search" })).toBe("/learn/searching/binary-search");
    expect(linkPath({ kind: "problem", id: "two-sum" })).toBe("/problems/two-sum");
  });

  it("subscribes once and goes to the page a link names", async () => {
    const { history } = renderApp("/");
    await waitFor(() => expect(fake().state.sendLink).not.toBeNull());
    act(() => fake().state.sendLink!({ kind: "problem", id: "two-sum" }));
    await waitFor(() => expect(history.location.pathname).toBe("/problems/two-sum"));
    act(() => fake().state.sendLink!({ kind: "learn", subject: "searching", topic: "binary-search" }));
    await waitFor(() => expect(history.location.pathname).toBe("/learn/searching/binary-search"));
  });
});
