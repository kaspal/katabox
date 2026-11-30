// `katabox://` links (ADR 0044): Rust accepts exactly katabox://learn/<subject>/<topic> and
// katabox://problem/<id> (anything else never reaches the UI) and sends them on one channel;
// the shell opens it once and goes to the page. An unknown id shows that page's not-found.
import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { LinkTarget } from "@/bindings";
import { api } from "@/lib/api";

/** The app path a link opens (for tests and the palette's history). */
export function linkPath(t: LinkTarget): string {
  return t.kind === "learn" ? `/learn/${t.subject}/${t.topic}` : `/problems/${t.id}`;
}

export function useKataboxLinks() {
  const navigate = useNavigate();
  useEffect(() => {
    let live = true;
    void api
      .linksSubscribe((t) => {
        if (!live) return;
        if (t.kind === "learn") void navigate({ to: "/learn/$subject/$topic", params: { subject: t.subject, topic: t.topic } });
        else void navigate({ to: "/problems/$problemId", params: { problemId: t.id } });
      })
      .catch(() => {
        // No links without the backend (tests, a failed start): nothing to open.
      });
    return () => {
      live = false;
    };
  }, [navigate]);
}
