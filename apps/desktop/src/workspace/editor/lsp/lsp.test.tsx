import { describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { EditorView } from "@codemirror/view";
import { language as cmLanguage } from "@codemirror/language";
import type { LspStatus } from "@/bindings";
import { TooltipProvider } from "@/components/ui/tooltip";
import { sanitizeHTML } from "@/workspace/editor/lsp/sanitize";
import { EditorStatusBar } from "@/workspace/editor/lsp/EditorStatusBar";
import type { ServerState } from "@/workspace/editor/lsp/useLanguageServer";
import { renderApp } from "@/test/renderApp";
import { setFakeApi, useFakeApi } from "@/test/mockApi";
import { AUTOSAVE_MS } from "@/workspace/hooks";

vi.mock("@/lib/api", async () => (await import("@/test/mockApi")).apiModule);

describe("sanitizeHTML", () => {
  it("keeps formatting and code, drops scripts, handlers, links and media", () => {
    const html = sanitizeHTML(
      '<p onclick="x()">Hi <strong>there</strong> <a href="javascript:alert(1)">link</a></p>' +
        '<script>alert(1)</script><img src=x onerror="alert(2)"><style>*{}</style>' +
        '<pre><code class="language-python">x = 1</code></pre><iframe src="https://evil"></iframe>',
    );
    expect(html).toBe('<p>Hi <strong>there</strong> link</p><pre><code class="language-python">x = 1</code></pre>');
    expect(sanitizeHTML('<span class="x" style="color:red" data-a="1">t</span>')).toBe('<span class="x">t</span>');
    expect(sanitizeHTML('<div class="a&quot;b">t</div>')).toBe("<div>t</div>");
  });
});

describe("EditorStatusBar", () => {
  const states: [ServerState, RegExp][] = [
    [{ state: "off" }, /No language server/],
    [{ state: "connecting" }, /Python language server: starting/],
    [{ state: "starting" }, /Python language server: starting/],
    [{ state: "ready" }, /Python ready/],
    [{ state: "restarting", attempt: 2, delay_ms: 2000 }, /restarting \(attempt 2\)/],
    [{ state: "stopped" }, /paused while idle/],
    [{ state: "unavailable", reason: "not installed" }, /Python language server: unavailable/],
  ];
  it.each(states)("shows %j", (server, text) => {
    render(
      <TooltipProvider>
        <EditorStatusBar save="idle" snippets={[]} language="python" server={server} status={{ line: 3, col: 7, errors: 2, warnings: 1 }} onFormat={() => {}} />
      </TooltipProvider>,
    );
    expect(screen.getByTestId("lsp-status")).toHaveTextContent(text);
    expect(screen.getByTestId("problems-count")).toHaveTextContent("2 errors");
    expect(screen.getByTestId("problems-count")).toHaveTextContent("1 warning");
    expect(screen.getByText("Ln 3, Col 7")).toBeInTheDocument();
    // Format needs a ready server.
    expect(screen.getByRole("button", { name: "Format" })).toHaveProperty("disabled", server.state !== "ready");
  });

  it("keeps a long status on one line: the status text truncates, the counts never wrap", () => {
    // PHP has no server, so its status is the longest ("… unavailable · basic completion …").
    render(
      <TooltipProvider>
        <EditorStatusBar save="idle" snippets={[]}
          language="php"
          server={{ state: "unavailable", reason: "not bundled" }}
          status={{ line: 28, col: 1, errors: 0, warnings: 0 }}
          onFormat={() => {}}
          basicCompletion
        />
      </TooltipProvider>,
    );
    const label = screen.getByTestId("lsp-status");
    expect(label).toHaveAttribute("title", expect.stringMatching(/^PHP language server: unavailable · basic completion/));
    expect(label).toHaveClass("min-w-0");
    expect(label.querySelector(".truncate")).toHaveTextContent(/unavailable · basic completion/);
    expect(label.parentElement!.closest(".whitespace-nowrap")).toHaveClass("overflow-hidden");
    expect(screen.getByTestId("problems-count")).toHaveClass("shrink-0");
    expect(screen.getByText("Ln 28, Col 1").parentElement).toHaveClass("shrink-0");
  });
});

async function editor() {
  const host = await screen.findByTestId("code-editor");
  await waitFor(() => expect(host.querySelector(".cm-editor")).not.toBeNull());
  return EditorView.findFromDOM(host.querySelector(".cm-editor") as HTMLElement)!;
}

describe("Workspace with a language server", () => {
  useFakeApi();

  it("edits TypeScript as plain JavaScript when asked, remembered per problem; the judge stays TypeScript", async () => {
    const fake = setFakeApi({ lastLanguage: "typescript" });
    const { user } = renderApp("/problems/two-sum");
    const v = await editor();
    await waitFor(() => expect(v.state.facet(cmLanguage)?.name).toBe("typescript"));
    await waitFor(() => expect(fake.api.lspConnect).toHaveBeenLastCalledWith("two-sum", "typescript", expect.any(String), expect.any(Function)));
    expect(screen.getByRole("radio", { name: "TypeScript checking" })).toHaveAttribute("data-state", "on");

    await user.click(screen.getByRole("radio", { name: "JavaScript checking" }));
    await waitFor(() => expect(v.state.facet(cmLanguage)?.name).toBe("javascript"));
    await waitFor(() => expect(fake.api.lspConnect).toHaveBeenLastCalledWith("two-sum", "javascript", expect.any(String), expect.any(Function)));
    expect(fake.api.setSetting).toHaveBeenCalledWith("editor.script.two-sum", "js");

    await user.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() => expect(fake.api.run).toHaveBeenCalledTimes(1));
    expect(vi.mocked(fake.api.run).mock.calls[0][1]).toBe("typescript");
  });

  it("opens in the remembered JavaScript mode, and offers the toggle only for TypeScript", async () => {
    const fake = setFakeApi({ lastLanguage: "typescript", settings: { "editor.script.two-sum": "js" } });
    renderApp("/problems/two-sum");
    const v = await editor();
    await waitFor(() => expect(v.state.facet(cmLanguage)?.name).toBe("javascript"));
    expect(screen.getByRole("radio", { name: "JavaScript checking" })).toHaveAttribute("data-state", "on");
    expect(fake.api.lspConnect).not.toHaveBeenCalledWith("two-sum", "typescript", expect.any(String), expect.any(Function));
  });

  it("has no JS / TS toggle for other languages", async () => {
    setFakeApi({ lastLanguage: "python" });
    renderApp("/problems/two-sum");
    await editor();
    expect(screen.queryByTestId("script-mode")).toBeNull();
  });

  it("connects, initializes through the bridge and shows diagnostics", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    renderApp("/problems/two-sum");
    await editor();
    await waitFor(() => expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "ready"));
    expect(fake.api.lspConnect).toHaveBeenCalledWith("two-sum", "python", expect.any(String), expect.any(Function));
    const init = fake.state.lspSent.find((m) => m.method === "initialize");
    expect(init).toBeDefined();
    await waitFor(() => expect(fake.state.lspSent.some((m) => m.method === "textDocument/didOpen")).toBe(true));
    await waitFor(() => expect(screen.getByTestId("problems-count")).toHaveTextContent("1 error"));
    expect(screen.getByRole("button", { name: "Format" })).toBeEnabled();
  });

  it("reconnects after a crash restart and wakes a server stopped while idle", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    renderApp("/problems/two-sum");
    const v = await editor();
    await waitFor(() => expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "ready"));
    expect(fake.api.lspConnect).toHaveBeenCalledTimes(1);

    // The bridge restarted the server after a crash: a new client initializes the new
    // process on the same session.
    act(() => fake.state.lspEmit?.({ kind: "status", status: { state: "restarting", attempt: 1, delay_ms: 1000 } }));
    act(() => fake.state.lspEmit?.({ kind: "status", status: { state: "starting" } }));
    await waitFor(() => expect(fake.state.lspSent.filter((m) => m.method === "initialize")).toHaveLength(2));
    expect(fake.api.lspConnect).toHaveBeenCalledTimes(1);

    // Stopped while idle; typing connects a new session.
    act(() => fake.state.lspEmit?.({ kind: "status", status: { state: "stopped" } as LspStatus }));
    expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "stopped");
    act(() => {
      v.dispatch({ changes: { from: v.state.doc.length, insert: "# edit\n" } });
    });
    await waitFor(() => expect(fake.api.lspConnect).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "ready"));
    expect(fake.api.lspSend).toHaveBeenLastCalledWith("python", 2, expect.any(String));
  });

  it("releases its session when the workspace closes", async () => {
    const fake = setFakeApi({ lastLanguage: "python" });
    const { unmount } = renderApp("/problems/two-sum");
    await editor();
    await waitFor(() => expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "ready"));
    unmount();
    expect(fake.api.lspDisconnect).toHaveBeenCalledWith("python", 1);
  });

  it("keeps the editor working without a server and says why", async () => {
    const fake = setFakeApi({ lastLanguage: "php" });
    renderApp("/problems/two-sum");
    const v = await editor();
    await waitFor(() => expect(screen.getByTestId("lsp-status")).toHaveAttribute("data-state", "unavailable"));
    expect(screen.getByTestId("lsp-status")).toHaveTextContent("PHP language server: unavailable");
    expect(fake.api.lspConnect).not.toHaveBeenCalled();
    act(() => {
      v.dispatch({ changes: { from: v.state.doc.length, insert: "// still editing\n" } });
    });
    await waitFor(() => expect(fake.drafts.get("two-sum:php")).toContain("still editing"), { timeout: AUTOSAVE_MS + 2000 });
  });
});

describe("Problem tabs and editor settings", () => {
  useFakeApi();

  it("tabs show their whole names in panes of every width", async () => {
    renderApp("/problems/two-sum");
    const tabs = await screen.findByTestId("problem-tabs");
    // Where one line is too short they take a second one; no name is cut or hidden.
    expect(tabs).toHaveClass("flex-wrap");
    for (const name of ["Description", "Hints", "Editorial", "Submissions", "Notes", "History"]) {
      const tab = within(tabs).getByRole("tab", { name });
      expect(tab).toHaveTextContent(name);
      expect(tab.querySelector("svg, .truncate, .hidden, .sr-only")).toBeNull();
      expect(tab).toHaveClass("whitespace-nowrap", "flex-none");
    }
  });

  it("ligatures are off by default and can be turned on", async () => {
    const fake = setFakeApi();
    const { user } = renderApp("/settings?section=editor");
    const group = await screen.findByRole("radiogroup", { name: "Font ligatures" });
    expect(within(group).getByRole("radio", { name: "Off" })).toHaveAttribute("data-state", "on");
    await user.click(within(group).getByRole("radio", { name: "On" }));
    expect(fake.api.setSetting).toHaveBeenCalledWith("editor.ligatures", true);
  });
});
