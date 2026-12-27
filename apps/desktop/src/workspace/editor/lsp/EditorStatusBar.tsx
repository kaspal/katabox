import { useTranslation } from "react-i18next";
import {
  AlertCircle,
  AlertTriangle,
  CircleCheck,
  CircleDashed,
  CircleSlash,
  Download,
  Loader2,
  PauseCircle,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { Language, SnippetRow } from "@/bindings";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { insertIntoEditor } from "@/lib/editorBridge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { EditorStatus } from "@/workspace/editor/CodeEditor";
import type { ServerState } from "@/workspace/editor/lsp/useLanguageServer";

/** Where the draft stands: also what a screen reader hears when it is saved. */
/** "2 errors"; on a narrow bar the number beside its sign. */
function Count({ n, children }: { n: number; children: string }) {
  return (
    <>
      <span className="hidden @[620px]:inline" title={children}>{children}</span>
      <span className="tabular-nums @[620px]:hidden" title={children} aria-hidden>{n}</span>
    </>
  );
}

export function SaveState({ save }: { save: "idle" | "saving" | "saved" | "error" }) {
  const { t } = useTranslation();
  return (
    <span className={cn("flex-none", save === "error" && "font-semibold text-destructive")} aria-live="polite" data-testid="save-state">
      {save === "saving" ? t("workspace.save.saving") : save === "saved" ? t("workspace.save.saved") : save === "error" ? t("workspace.save.error") : ""}
    </span>
  );
}

/** Your snippets for this language, put in at the cursor; the first line opens the page that
 * keeps them. The same as `/snip` and the palette. */
function SnippetsMenu({ snippets, disabled }: { snippets: SnippetRow[]; disabled: boolean }) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="xs" disabled={disabled}>
          {t("snippets.title")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-w-80 min-w-56"
        onCloseAutoFocus={(e) => {
          // A snippet was put in: the focus is in the code, not on the button.
          if (document.activeElement?.closest(".cm-editor")) e.preventDefault();
        }}
      >
        <DropdownMenuItem asChild>
          <Link to="/settings" search={{ section: "editor" }}>
            {t("snippets.manage")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {snippets.length === 0 ? (
          <p className="px-3 py-2 text-[13px] text-muted-foreground">{t("snippets.none")}</p>
        ) : (
          snippets.map((s) => (
            <DropdownMenuItem key={s.uid} onSelect={() => window.setTimeout(() => insertIntoEditor(s.body))}>
              <span className="truncate" title={s.name}>
                {s.name}
              </span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Server status, problems count, save state and cursor position under the editor. */
export function EditorStatusBar({
  language,
  server,
  status,
  save,
  snippets,
  readOnly = false,
  onFormat,
  onInstall,
  basicCompletion = false,
  completionNote,
}: {
  language: Language;
  server: ServerState;
  status: EditorStatus | null;
  save: "idle" | "saving" | "saved" | "error";
  /** Your snippets for this language. */
  snippets: SnippetRow[];
  /** A debug session shows this code: nothing can be put in. */
  readOnly?: boolean;
  onFormat: () => void;
  /** Offered when the server is unavailable because it is not installed. */
  onInstall?: () => void;
  /** A static completion list stands in for the missing server (PHP). */
  basicCompletion?: boolean;
  /** What completes instead of a server (SQL: the problem's tables and columns). */
  completionNote?: string;
}) {
  const { t } = useTranslation();
  const name = t(`languages.${language}`);
  const text = (() => {
    switch (server.state) {
      case "off":
        return t("lsp.status.off");
      case "connecting":
      case "starting":
        return t("lsp.status.starting", { language: name });
      case "ready":
        return t("lsp.status.ready", { language: name });
      case "restarting":
        return t("lsp.status.restarting", { language: name, attempt: server.attempt });
      case "stopped":
        return t("lsp.status.stopped", { language: name });
      case "unavailable":
        return t("lsp.status.unavailable", { language: name });
    }
  })();
  const Icon =
    server.state === "ready"
      ? CircleCheck
      : server.state === "connecting" || server.state === "starting" || server.state === "restarting"
        ? Loader2
        : server.state === "stopped"
          ? PauseCircle
          : server.state === "unavailable"
            ? CircleSlash
            : CircleDashed;
  const reason = server.state === "unavailable" ? server.reason : null;
  // The status text is the one part that gives way on a narrow bar: it truncates (full text
  // in the title) so the counts and the cursor position never wrap.
  const note = completionNote ?? (basicCompletion ? t("lsp.status.basicCompletion") : null);
  const fullText = note ? `${text} · ${note}` : text;
  const label = (
    <span
      className={cn("inline-flex min-w-0 items-center gap-1.5", server.state === "ready" && "text-verdict-accepted")}
      role="status"
      data-testid="lsp-status"
      data-state={server.state}
      title={fullText}
    >
      <Icon
        aria-hidden
        className={cn(
          "size-3.5",
          Icon === Loader2 && "animate-spin",
          "shrink-0",
        )}
      />
      <span className="truncate @max-[480px]:sr-only">
        {text}
        {note && <span data-testid="basic-completion"> · {note}</span>}
      </span>
    </span>
  );
  return (
    <div className="@container shrink-0 bg-panel2">
      <div className="flex min-h-12 items-center gap-x-4 overflow-hidden whitespace-nowrap pr-2.5 pl-5 text-[13px] text-muted-foreground low:min-h-9 max-[1279px]:gap-x-3 max-[1279px]:pl-4">
      {reason ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span tabIndex={0} className="flex min-w-0 cursor-help">
              {label}
            </span>
          </TooltipTrigger>
          <TooltipContent className="max-w-md">{t("lsp.reason", { reason })}</TooltipContent>
        </Tooltip>
      ) : (
        label
      )}
      {onInstall && reason === "not installed" && (
        <Button variant="ghost" size="sm" className="h-9" onClick={onInstall}>
          <Download aria-hidden />
          {t("install.install")}
        </Button>
      )}
      {status && (
        <span className="inline-flex shrink-0 items-center gap-3" data-testid="problems-count">
          <span className={cn("inline-flex items-center gap-1", status.errors > 0 && "text-destructive")}>
            <AlertCircle aria-hidden className="size-3.5" />
            <Count n={status.errors}>{t("lsp.errors", { count: status.errors })}</Count>
          </span>
          <span className={cn("inline-flex items-center gap-1", status.warnings > 0 && "text-verdict-error")}>
            <AlertTriangle aria-hidden className="size-3.5" />
            <Count n={status.warnings}>{t("lsp.warnings", { count: status.warnings })}</Count>
          </span>
        </span>
      )}
      <span className="ml-auto inline-flex shrink-0 items-center gap-x-3">
        <SaveState save={save} />
        {status && <span className="tabular-nums @max-[430px]:hidden">{t("lsp.position", { line: status.line, col: status.col })}</span>}
        <SnippetsMenu snippets={snippets} disabled={readOnly} />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="xs"
              onClick={onFormat}
              disabled={server.state !== "ready"}
              aria-keyshortcuts="Shift+Alt+F"
            >
              {t("lsp.format")}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t("lsp.formatHint")}</TooltipContent>
        </Tooltip>
      </span>
      </div>
    </div>
  );
}
