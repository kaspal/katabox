// Settings › AI tutor (ADR 0045; adapted from KataBox Arch): off by default. The provider (your
// own Anthropic key, or any OpenAI-compatible server such as Ollama), the model, the key in the
// system keychain (set, replace, remove: never shown again; or copied from KataBox Arch), Test
// connection, timeouts, the tokens spent, and the privacy note. Nothing here sends a request
// except Test connection.
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, KeyRound, PlugZap, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import type { AiConfig, AiConfigInput, AiConnection } from "@/bindings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { queryKeys, useAiArchKey, useAiConfig, useAiUsage } from "@/lib/queries";

type Provider = "off" | "anthropic" | "openai-compat";
const PROVIDERS: Provider[] = ["off", "anthropic", "openai-compat"];
const CUSTOM = "custom";

const input = (c: AiConfig, patch: Partial<AiConfigInput>): AiConfigInput => ({
  provider: c.provider,
  model: c.model,
  base_url: c.base_url,
  connect_timeout_s: c.connect_timeout_s,
  total_timeout_s: c.total_timeout_s,
  preview_skip: c.preview_skip,
  ...patch,
});

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </>
  );
}

function KeyDialog({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (c: AiConfig) => void }) {
  const { t, i18n } = useTranslation();
  const [key, setKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) {
      setKey("");
      setError(null);
    }
  }, [open]);
  const save = async () => {
    setBusy(true);
    setError(null);
    const value = key;
    // The field is cleared at once: the key lives only in the keychain from here on.
    setKey("");
    try {
      onSaved(await api.setAiKey(value));
      onClose();
    } catch (e) {
      setError(describeError(i18n, e).summary);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent data-testid="tutor-key-dialog">
        <DialogHeader>
          <DialogTitle>{t("settings.tutor.keyTitle")}</DialogTitle>
          <DialogDescription>{t("settings.tutor.keyIntro")}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-3"
        >
          <Input type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.target.value)} aria-label={t("settings.tutor.key")} autoFocus />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("tutor.cancel")}
            </Button>
            <Button type="submit" disabled={busy || key.trim().length === 0}>
              {t("settings.tutor.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TutorSettings() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const config = useAiConfig();
  const usage = useAiUsage();
  // Asked only here: whether KataBox Arch has an Anthropic key on this machine (never the key).
  const archKey = useAiArchKey(config.data?.provider === "anthropic" && !config.data.has_key);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);
  const [conn, setConn] = useState<AiConnection | null>(null);
  const [testing, setTesting] = useState(false);
  const c = config.data;
  const [url, setUrl] = useState("");
  const [model, setModel] = useState("");
  const [timeouts, setTimeouts] = useState({ connect: "10", total: "90" });
  useEffect(() => {
    if (!c) return;
    setUrl(c.base_url ?? "");
    setModel(c.model);
    setTimeouts({ connect: String(c.connect_timeout_s), total: String(c.total_timeout_s) });
  }, [c]);
  if (!c) return null;

  const saved = (next: AiConfig) => qc.setQueryData(queryKeys.aiConfig, next);
  const save = async (patch: Partial<AiConfigInput>) => {
    setError(null);
    setNotice(null);
    try {
      saved(await api.setAiConfig(input(c, patch)));
      setConn(null);
    } catch (e) {
      setError(describeError(i18n, e).summary);
    }
  };
  const provider: Provider = (c.provider as Provider | null) ?? "off";
  const n = new Intl.NumberFormat(i18n.language);
  const usd = new Intl.NumberFormat(i18n.language, { style: "currency", currency: "USD", maximumFractionDigits: 4 });
  const anthropicPreset = c.models.some((m) => m.id === c.model) ? c.model : CUSTOM;
  const serverPreset = c.servers.find((s) => s.base_url === c.base_url)?.id ?? CUSTOM;

  return (
    <div className="space-y-6">
      <p className="max-w-2xl text-sm text-muted-foreground">{t("settings.tutor.intro")}</p>
      <div className="grid grid-cols-[11rem_1fr] items-center gap-x-6 gap-y-4">
        <Line label={t("settings.tutor.provider")}>
          <ToggleGroup
            type="single"
            variant="outline"
            value={provider}
            aria-label={t("settings.tutor.provider")}
            onValueChange={(v) => {
              if (!v) return;
              const p = v as Provider;
              if (p === "off") return void save({ provider: null });
              if (p === "anthropic") return void save({ provider: p, model: c.models.some((m) => m.id === c.model) ? c.model : (c.models[0]?.id ?? c.model) });
              const base = c.base_url ?? c.servers[0]?.base_url ?? null;
              return void save({ provider: p, base_url: base, model: c.models.some((m) => m.id === c.model) ? "llama3.1" : c.model });
            }}
          >
            {PROVIDERS.map((p) => (
              <ToggleGroupItem key={p} value={p} className="px-3">
                {t(`settings.tutor.providers.${p}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Line>

        {provider === "anthropic" && (
          <Line label={t("settings.tutor.model")}>
            <Select value={anthropicPreset} onValueChange={(v) => v !== CUSTOM && void save({ model: v })}>
              <SelectTrigger className="w-72" aria-label={t("settings.tutor.model")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {c.models.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.id} · {t(`settings.tutor.hint.${m.hint as "balanced" | "cheapest" | "deepest"}`)}
                  </SelectItem>
                ))}
                <SelectItem value={CUSTOM}>{t("settings.tutor.customModel")}</SelectItem>
              </SelectContent>
            </Select>
            {anthropicPreset === CUSTOM && (
              <Input className="w-64" value={model} onChange={(e) => setModel(e.target.value)} onBlur={() => model !== c.model && void save({ model })} aria-label={t("settings.tutor.customModel")} />
            )}
          </Line>
        )}

        {provider === "openai-compat" && (
          <>
            <Line label={t("settings.tutor.server")}>
              <Select
                value={serverPreset}
                onValueChange={(v) => {
                  const s = c.servers.find((x) => x.id === v);
                  if (s) void save({ base_url: s.base_url });
                }}
              >
                <SelectTrigger className="w-56" aria-label={t("settings.tutor.server")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {c.servers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {t(`settings.tutor.servers.${s.id as "ollama" | "lm-studio" | "openai"}`)}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM}>{t("settings.tutor.customUrl")}</SelectItem>
                </SelectContent>
              </Select>
            </Line>
            <Line label={t("settings.tutor.baseUrl")}>
              <Input className="w-80 font-mono text-xs" value={url} onChange={(e) => setUrl(e.target.value)} onBlur={() => url !== (c.base_url ?? "") && void save({ base_url: url.trim() || null })} aria-label={t("settings.tutor.baseUrl")} />
              <span className="text-sm text-muted-foreground">{t("settings.tutor.urlRule")}</span>
            </Line>
            <Line label={t("settings.tutor.model")}>
              <Input className="w-64" value={model} onChange={(e) => setModel(e.target.value)} onBlur={() => model !== c.model && void save({ model })} aria-label={t("settings.tutor.model")} />
              {conn && conn.models.length > 0 && (
                <Select value={conn.models.includes(c.model) ? c.model : undefined} onValueChange={(v) => void save({ model: v })}>
                  <SelectTrigger className="w-56" aria-label={t("settings.tutor.serverModels")}>
                    <SelectValue placeholder={t("settings.tutor.serverModels")} />
                  </SelectTrigger>
                  <SelectContent>
                    {conn.models.slice(0, 100).map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Line>
          </>
        )}

        {provider !== "off" && (
          <>
            <Line label={t("settings.tutor.key")}>
              <span className="flex items-center gap-1.5 text-sm" data-testid="tutor-key-status">
                <KeyRound aria-hidden className="size-4" />
                {!c.keychain_available ? t("settings.tutor.noKeychain") : c.has_key ? t("settings.tutor.keyStored") : provider === "openai-compat" ? t("settings.tutor.keyOptional") : t("settings.tutor.keyNone")}
              </span>
              {c.keychain_available && (
                <Button variant="outline" size="sm" onClick={() => setKeyOpen(true)}>
                  {c.has_key ? t("settings.tutor.replaceKey") : t("settings.tutor.setKey")}
                </Button>
              )}
              {c.has_key && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (window.confirm(t("settings.tutor.removeConfirm"))) void api.removeAiKey().then(saved, (e) => setError(describeError(i18n, e).summary));
                  }}
                >
                  {t("settings.tutor.removeKey")}
                </Button>
              )}
            </Line>
            {provider === "anthropic" && !c.has_key && archKey.data === true && (
              <Line label={t("settings.tutor.archKey")}>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2"
                  data-testid="tutor-arch-key"
                  onClick={() =>
                    void api.useArchKey().then(
                      (next) => {
                        saved(next);
                        setNotice(t("settings.tutor.archKeyCopied"));
                      },
                      (e) => setError(describeError(i18n, e).summary),
                    )
                  }
                >
                  <Copy aria-hidden className="size-4" />
                  {t("settings.tutor.archKeyUse")}
                </Button>
                <span className="text-sm text-muted-foreground">{t("settings.tutor.archKeyNote")}</span>
              </Line>
            )}
            <Line label={t("settings.tutor.test")}>
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                disabled={testing}
                onClick={() => {
                  setTesting(true);
                  setError(null);
                  setConn(null);
                  api
                    .testAiConnection()
                    .then(setConn, (e) => setError(describeError(i18n, e).summary))
                    .finally(() => setTesting(false));
                }}
              >
                <PlugZap aria-hidden className="size-4" />
                {t("settings.tutor.testButton")}
              </Button>
              {conn && (
                <span className="text-sm" data-testid="tutor-test-ok">
                  {t("settings.tutor.testOk", { count: conn.models.length, endpoint: conn.endpoint })}
                </span>
              )}
            </Line>
            <Line label={t("settings.tutor.timeouts")}>
              <label className="flex items-center gap-1.5 text-sm">
                {t("settings.tutor.connect")}
                <Input
                  type="number"
                  min={1}
                  max={60}
                  className="w-20"
                  value={timeouts.connect}
                  onChange={(e) => setTimeouts((x) => ({ ...x, connect: e.target.value }))}
                  onBlur={() => Number(timeouts.connect) !== c.connect_timeout_s && void save({ connect_timeout_s: Math.round(Number(timeouts.connect)) })}
                />
              </label>
              <label className="flex items-center gap-1.5 text-sm">
                {t("settings.tutor.total")}
                <Input
                  type="number"
                  min={5}
                  max={600}
                  className="w-20"
                  value={timeouts.total}
                  onChange={(e) => setTimeouts((x) => ({ ...x, total: e.target.value }))}
                  onBlur={() => Number(timeouts.total) !== c.total_timeout_s && void save({ total_timeout_s: Math.round(Number(timeouts.total)) })}
                />
              </label>
            </Line>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive" data-testid="tutor-settings-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}

      <div className="space-y-2 border-t pt-5" data-testid="tutor-usage">
        <h3 className="font-semibold">{t("settings.tutor.usage")}</h3>
        {(usage.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("settings.tutor.usageNone")}</p>
        ) : (
          <table className="text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="pr-6 font-normal">{t("settings.tutor.model")}</th>
                <th className="pr-6 font-normal">{t("settings.tutor.requests")}</th>
                <th className="pr-6 font-normal">{t("settings.tutor.tokensIn")}</th>
                <th className="pr-6 font-normal">{t("settings.tutor.tokensOut")}</th>
                <th className="font-normal">{t("settings.tutor.cost")}</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {usage.data!.map((u) => (
                <tr key={`${u.provider}/${u.model}`}>
                  <td className="pr-6 font-sans">{u.model}</td>
                  <td className="pr-6">{n.format(u.requests)}</td>
                  <td className="pr-6">{n.format(u.input_tokens)}</td>
                  <td className="pr-6">{n.format(u.output_tokens)}</td>
                  <td>{u.cost_usd !== null ? usd.format(u.cost_usd) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          {c.preview_skip && (
            <Button variant="outline" size="sm" className="gap-2" onClick={() => void api.resetAiPreviews().then(saved)}>
              <RotateCcw aria-hidden className="size-4" />
              {t("settings.tutor.resetPreviews")}
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="gap-2"
            onClick={() => {
              if (!window.confirm(t("settings.tutor.clearConfirm"))) return;
              void api.clearAiHistory().then(() => {
                setNotice(t("settings.tutor.cleared"));
                void qc.invalidateQueries({ queryKey: ["tutor-latest"] });
                void qc.invalidateQueries({ queryKey: ["tutor-thread"] });
              });
            }}
          >
            <Trash2 aria-hidden className="size-4" />
            {t("settings.tutor.clear")}
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-md border p-3 text-sm" data-testid="tutor-privacy">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold">{t("settings.tutor.privacyTitle")}</p>
          <p>{t("settings.tutor.privacy")}</p>
          <p>{t("settings.tutor.billing")}</p>
        </div>
      </div>

      <KeyDialog open={keyOpen} onClose={() => setKeyOpen(false)} onSaved={saved} />
    </div>
  );
}

/** Settings › Developer (debug builds with dev data): the fake provider's scenario. */
export function TutorFakeRow() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const c = useAiConfig().data;
  const [error, setError] = useState<string | null>(null);
  if (!c || c.fake_scenarios.length === 0) return null;
  return (
    <div className="grid grid-cols-[11rem_1fr] items-center gap-x-6 gap-y-1.5">
      <div className="text-sm text-muted-foreground">{t("settings.tutor.fake")}</div>
      <div className="flex flex-wrap items-center gap-3">
        <Select
          value={c.fake ?? "off"}
          onValueChange={(v) =>
            void api.setAiFake(v === "off" ? null : v).then(
              (next) => qc.setQueryData(queryKeys.aiConfig, next),
              (e) => setError(describeError(i18n, e).summary),
            )
          }
        >
          <SelectTrigger className="w-56" aria-label={t("settings.tutor.fake")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="off">{t("settings.tutor.providers.off")}</SelectItem>
            {c.fake_scenarios.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">{t("settings.tutor.fakeHint")}</span>
        {error && <span className="text-sm text-destructive">{error}</span>}
      </div>
    </div>
  );
}
