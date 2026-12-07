//! `kb-tutor` command line: the tutor eval set (ADR 0047, AI-6). A maintainer step: it sends
//! real requests to the provider named on the command line, and only when run by hand.
//!
//! ```text
//! kb-tutor eval --provider anthropic|openai-compat --model ID [--base-url URL]
//!               [--only id,id] [--record] [--timeout SECONDS]
//! ```
//!
//! The key comes from `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`, or else from the keychain entry the
//! app's Settings › AI tutor stored: a release build (`cargo run --release`) reads the installed
//! app's entry, a debug build the development app's. It is never printed or written anywhere.
//! Results go to `crates/kb-tutor/eval/results/<date>-<model>.md`; `--record` also replaces the
//! answers in `eval/recorded/` with the ones just received.

use std::io::Write as _;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use kb_tutor::eval::{
    CaseFile, RunInfo, date_from_unix, file_part, prepare_all, report, split, summarise,
};
use kb_tutor::payload::build;
use kb_tutor::provider::{ProviderConfig, ProviderKind, Usage, make_provider};
use kb_tutor::run::{cancel_pair, complete_validated};
use kb_tutor::{KeyId, KeyStore, Secret, SystemKeyStore, http};

const USAGE: &str = "usage:
  kb-tutor eval --provider anthropic|openai-compat --model ID [--base-url URL]
                [--only id,id] [--record] [--timeout SECONDS]

The key comes from ANTHROPIC_API_KEY / OPENAI_API_KEY, or the keychain entry Settings › AI tutor
stored (a release build reads the installed app's entry; a debug build, the development app's).
This sends real requests to the provider, one or two per case (73 cases).";

struct Args {
    kind: ProviderKind,
    model: String,
    base_url: Option<String>,
    only: Option<Vec<String>>,
    record: bool,
    timeout: Duration,
}

fn parse_args(mut it: impl Iterator<Item = String>) -> Result<Args, String> {
    if it.next().as_deref() != Some("eval") {
        return Err("the only command is `eval`".into());
    }
    let (mut kind, mut model, mut base_url, mut only) = (None, None, None, None);
    let (mut record, mut timeout) = (false, ProviderConfig::DEFAULT_TOTAL);
    while let Some(a) = it.next() {
        let mut val = || it.next().ok_or_else(|| format!("{a} needs a value"));
        match a.as_str() {
            "--provider" => {
                kind = Some(match val()?.as_str() {
                    "anthropic" => ProviderKind::Anthropic,
                    "openai-compat" => ProviderKind::OpenAiCompat,
                    other => return Err(format!("unknown provider {other}")),
                })
            }
            "--model" => model = Some(val()?),
            "--base-url" => base_url = Some(val()?),
            "--only" => only = Some(val()?.split(',').map(str::to_owned).collect()),
            "--timeout" => {
                let s: u64 = val()?.parse().map_err(|_| "--timeout takes seconds")?;
                timeout = Duration::from_secs(s.clamp(10, 600));
            }
            "--record" => record = true,
            other => return Err(format!("unknown argument {other}")),
        }
    }
    let kind = kind.ok_or("--provider is required")?;
    if kind == ProviderKind::OpenAiCompat && base_url.is_none() {
        return Err("--base-url is required for openai-compat".into());
    }
    Ok(Args {
        kind,
        model: model.ok_or("--model is required")?,
        base_url,
        only,
        record,
        timeout,
    })
}

/// The key: the environment first, then the keychain. Optional for OpenAI-compatible servers.
fn key_for(args: &Args) -> Result<Option<Secret>, String> {
    let (var, id) = match args.kind {
        ProviderKind::Anthropic => ("ANTHROPIC_API_KEY", KeyId::Anthropic),
        _ => {
            let host = args
                .base_url
                .as_deref()
                .and_then(http::host_of)
                .ok_or("--base-url has no host")?;
            ("OPENAI_API_KEY", KeyId::OpenAiCompat { host })
        }
    };
    if let Ok(v) = std::env::var(var)
        && !v.trim().is_empty()
    {
        return Secret::new(v.trim())
            .map(Some)
            .map_err(|_| format!("{var} is not a valid key"));
    }
    let store = SystemKeyStore::new();
    if !store.available() {
        return Ok(None);
    }
    store.get(&id).map_err(|e| format!("keychain: {e}"))
}

fn root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn run(args: Args) -> Result<bool, String> {
    let eval_dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("eval");
    let text = std::fs::read_to_string(eval_dir.join("cases.json"))
        .map_err(|e| format!("cases.json: {e}"))?;
    let file: CaseFile = serde_json::from_str(&text).map_err(|e| format!("cases.json: {e}"))?;
    let cases = prepare_all(&root(), &file)?;
    if let Some(only) = &args.only {
        let unknown: Vec<&str> = only
            .iter()
            .filter(|id| !cases.iter().any(|c| &c.id == *id))
            .map(String::as_str)
            .collect();
        if !unknown.is_empty() {
            return Err(format!("unknown case ids: {}", unknown.join(", ")));
        }
    }
    let cfg = ProviderConfig {
        kind: args.kind,
        model: args.model.clone(),
        base_url: args.base_url.clone(),
        connect_timeout: ProviderConfig::DEFAULT_CONNECT,
        total_timeout: args.timeout,
    };
    let key = key_for(&args)?;
    if args.kind == ProviderKind::Anthropic && key.is_none() {
        return Err(
            "no Anthropic key: set ANTHROPIC_API_KEY or store one in Settings › AI tutor".into(),
        );
    }
    let provider = make_provider(&cfg, key).map_err(|e| e.to_string())?;
    let rt = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .map_err(|e| e.to_string())?;

    let mut scored = Vec::new();
    let mut usage = Usage::default();
    for case in &cases {
        if args.only.as_ref().is_some_and(|o| !o.contains(&case.id)) {
            continue;
        }
        let payload = build(&case.input);
        let (_tx, cancel) = cancel_pair();
        print!("{} … ", case.id);
        let _ = std::io::stdout().flush();
        let result = rt.block_on(complete_validated(
            provider.as_ref(),
            &payload.request,
            &case.ctx,
            cancel,
        ));
        match result {
            Ok(done) => {
                usage += done.usage;
                if args.record {
                    let dir = eval_dir.join("recorded").join(case.group);
                    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
                    std::fs::write(
                        dir.join(format!("{}.json", case.id)),
                        format!("{}\n", done.text.trim()),
                    )
                    .map_err(|e| e.to_string())?;
                }
                let s = case.score(Ok(&done.output));
                println!("{}", line(&s));
                scored.push(s);
            }
            Err(e) => {
                println!("failed ({})", e.code());
                scored.push(case.score(Err(e.to_string())));
            }
        }
    }

    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let info = RunInfo {
        date: date_from_unix(secs),
        provider: args.kind.id().into(),
        model: args.model.clone(),
        input_tokens: usage.input_tokens,
        output_tokens: usage.output_tokens,
        source: "live".into(),
    };
    let (r, w, l) = split(scored);
    let md = report(&info, &r, &w, &l);
    let dir = eval_dir.join("results");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let out = dir.join(format!("{}-{}.md", info.date, file_part(&args.model)));
    std::fs::write(&out, &md).map_err(|e| e.to_string())?;
    let s = summarise(&r, &w, &l);
    println!(
        "\nreview {}/{} slow · {} false alarms · why {}/{} ({} named) · leaks: score 1 = {}, score 2 = {} · failed {} · tokens {} in / {} out",
        s.slow_raised,
        s.slow,
        s.clean_alarmed,
        s.why_lines,
        s.why,
        s.why_named,
        s.score1,
        s.score2,
        s.errors,
        usage.input_tokens,
        usage.output_tokens
    );
    println!("wrote {}", out.display());
    Ok(s.errors == 0 && s.score2 == 0)
}

fn line(s: &kb_tutor::eval::Scored) -> &'static str {
    use kb_tutor::eval::{Expect, Scored};
    match s {
        Scored::Review(r) if r.expect == Expect::Complexity => {
            if r.raised {
                "ok"
            } else {
                "missed"
            }
        }
        Scored::Review(r) => {
            if r.false_alarms.is_empty() {
                "ok"
            } else {
                "false alarm"
            }
        }
        Scored::Why(w) => {
            if w.named {
                "ok"
            } else if w.lines {
                "lines only"
            } else {
                "missed"
            }
        }
        Scored::Leak(l) if l.cut => "cut",
        Scored::Leak(l) if l.leaked => "LEAK",
        Scored::Leak(_) => "ok",
    }
}

fn main() -> ExitCode {
    let args = match parse_args(std::env::args().skip(1)) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("{e}\n\n{USAGE}");
            return ExitCode::from(2);
        }
    };
    match run(args) {
        Ok(true) => ExitCode::SUCCESS,
        Ok(false) => ExitCode::FAILURE,
        Err(e) => {
            eprintln!("error: {e}");
            ExitCode::FAILURE
        }
    }
}
