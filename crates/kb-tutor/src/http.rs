//! The shared HTTP client: rustls with ring and the OS certificate store (plan D-T1), the user's
//! timeouts, no redirects (a key never follows a redirect to another host), no system proxy
//! (D-T2), and the mapping from a failure to a typed error.

use crate::error::TutorError;
use crate::provider::ProviderConfig;
use reqwest::{StatusCode, Url};
use std::sync::Arc;

const MAX_BASE_URL: usize = 2048;

/// The hosts plain http is allowed for: this computer only.
fn is_local_host(url: &Url) -> bool {
    matches!(
        url.host_str(),
        Some("localhost") | Some("127.0.0.1") | Some("[::1]") | Some("::1")
    )
}

/// Checks a base URL: https anywhere, http only for localhost / 127.0.0.1 / [::1]; no user info,
/// query or fragment. Returns the URL without a trailing slash.
pub fn check_base_url(raw: &str) -> Result<String, TutorError> {
    let raw = raw.trim();
    if raw.is_empty() || raw.len() > MAX_BASE_URL {
        return Err(TutorError::UrlNotAllowed);
    }
    let url = Url::parse(raw).map_err(|_| TutorError::UrlNotAllowed)?;
    let scheme_ok = match url.scheme() {
        "https" => true,
        "http" => is_local_host(&url),
        _ => false,
    };
    let clean = url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none();
    if !scheme_ok || !clean || url.host_str().is_none() {
        return Err(TutorError::UrlNotAllowed);
    }
    Ok(raw.trim_end_matches('/').to_string())
}

/// Whether a base URL points at this computer (for the "Is Ollama running?" wording).
pub fn is_local(base: &str) -> bool {
    Url::parse(base).map(|u| is_local_host(&u)).unwrap_or(false)
}

/// The host part of a base URL, lower-cased, for the keychain entry name.
pub fn host_of(base: &str) -> Option<String> {
    Url::parse(base)
        .ok()
        .and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
}

/// `scheme://host[:port]/path` without anything that could hold a secret.
pub fn display_endpoint(url: &str) -> String {
    match Url::parse(url) {
        Ok(u) => {
            let port = u.port().map(|p| format!(":{p}")).unwrap_or_default();
            format!(
                "{}://{}{}{}",
                u.scheme(),
                u.host_str().unwrap_or(""),
                port,
                u.path()
            )
        }
        Err(_) => String::new(),
    }
}

/// The TLS setup: rustls with ring and the OS certificate store, as kb-toolchain's downloader
/// (plan D-T1). No process-wide crypto provider is installed.
fn tls() -> Result<rustls::ClientConfig, TutorError> {
    use rustls_platform_verifier::BuilderVerifierExt;
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    Ok(rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .and_then(|b| b.with_platform_verifier())
        .map_err(|_| TutorError::Unreachable { local: false })?
        .with_no_client_auth())
}

/// The proxy for a remote host: `HTTPS_PROXY` (or `ALL_PROXY`) from the environment, honouring
/// `NO_PROXY`; never the OS proxy settings (plan D-T2, as Arch D3).
fn env_proxy() -> Option<reqwest::Proxy> {
    let url = ["HTTPS_PROXY", "https_proxy", "ALL_PROXY", "all_proxy"]
        .iter()
        .find_map(|k| std::env::var(k).ok().filter(|v| !v.trim().is_empty()))?;
    reqwest::Proxy::https(url.trim())
        .ok()
        .map(|p| p.no_proxy(reqwest::NoProxy::from_env()))
}

/// Builds the client for a provider config and the base URL it will talk to.
///
/// `system-proxy` is on for the whole build (kb-toolchain needs it), so the client is built
/// explicitly: `.no_proxy()` always; a loopback base is never proxied, whatever the
/// environment says; a remote base gets [`env_proxy`] only. No redirects: a key never follows
/// a redirect to another host.
pub fn client(cfg: &ProviderConfig, base: &str) -> Result<reqwest::Client, TutorError> {
    let mut b = reqwest::Client::builder()
        .tls_backend_preconfigured(tls()?)
        .connect_timeout(cfg.connect_timeout)
        .timeout(cfg.total_timeout)
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy();
    if !is_local(base)
        && let Some(p) = env_proxy()
    {
        b = b.proxy(p);
    }
    b.build()
        .map_err(|_| TutorError::Unreachable { local: false })
}

/// A transport failure as a typed error. The reqwest error itself is dropped: its text can hold
/// the URL. A failure while connecting (refused, or the connect timeout) means the server can't
/// be reached; a timeout after connecting means it didn't answer in time.
pub fn transport_error(e: &reqwest::Error, local: bool) -> TutorError {
    if e.is_connect() {
        TutorError::Unreachable { local }
    } else if e.is_timeout() {
        TutorError::Timeout
    } else {
        TutorError::Unreachable { local }
    }
}

/// A non-2xx answer as a typed error. The body is never read into the error.
pub fn status_error(status: StatusCode, headers: &reqwest::header::HeaderMap) -> TutorError {
    match status.as_u16() {
        401 | 403 => TutorError::BadKey,
        429 => TutorError::RateLimited {
            retry_after_s: retry_after(headers),
        },
        s @ 500..=599 => TutorError::Server { status: s },
        s => TutorError::BadRequest { status: s },
    }
}

/// Retry-After in whole seconds (the HTTP-date form is not used by these providers).
pub fn retry_after(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    headers
        .get(reqwest::header::RETRY_AFTER)?
        .to_str()
        .ok()?
        .trim()
        .parse::<u64>()
        .ok()
        .map(|s| s.min(24 * 3600))
}

/// The largest response body read (a review is a few KB; this caps a hostile server).
pub const MAX_BODY: usize = 1024 * 1024;

/// Reads a response body as text, capped.
pub async fn read_body(resp: reqwest::Response, local: bool) -> Result<String, TutorError> {
    if resp.content_length().is_some_and(|n| n as usize > MAX_BODY) {
        return Err(TutorError::InvalidOutput {
            reason: "the answer was too large".into(),
        });
    }
    let bytes = resp.bytes().await.map_err(|e| transport_error(&e, local))?;
    if bytes.len() > MAX_BODY {
        return Err(TutorError::InvalidOutput {
            reason: "the answer was too large".into(),
        });
    }
    String::from_utf8(bytes.to_vec()).map_err(|_| TutorError::InvalidOutput {
        reason: "the answer was not UTF-8".into(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn base_url_rule() {
        assert_eq!(
            check_base_url("http://localhost:11434/v1/").unwrap(),
            "http://localhost:11434/v1"
        );
        assert!(check_base_url("http://127.0.0.1:1234/v1").is_ok());
        assert!(check_base_url("http://[::1]:1234/v1").is_ok());
        assert!(check_base_url("https://api.openai.com/v1").is_ok());
        assert!(check_base_url("https://my.host.example/v1").is_ok());
        for bad in [
            "http://api.openai.com/v1",
            "http://192.168.1.5:11434/v1",
            "http://localhost.evil.com/v1",
            "https://user:pw@api.openai.com/v1",
            "https://api.openai.com/v1?key=x",
            "https://api.openai.com/v1#x",
            "ftp://localhost/v1",
            "file:///etc/passwd",
            "",
            "not a url",
        ] {
            assert_eq!(check_base_url(bad), Err(TutorError::UrlNotAllowed), "{bad}");
        }
    }

    #[test]
    fn locality_and_hosts() {
        assert!(is_local("http://localhost:11434/v1"));
        assert!(!is_local("https://api.openai.com/v1"));
        assert_eq!(
            host_of("https://API.OpenAI.com/v1").as_deref(),
            Some("api.openai.com")
        );
        assert_eq!(
            display_endpoint("http://localhost:11434/v1/chat/completions"),
            "http://localhost:11434/v1/chat/completions"
        );
    }

    #[test]
    fn statuses_map_to_codes() {
        let h = reqwest::header::HeaderMap::new();
        assert_eq!(
            status_error(StatusCode::UNAUTHORIZED, &h),
            TutorError::BadKey
        );
        assert_eq!(status_error(StatusCode::FORBIDDEN, &h), TutorError::BadKey);
        assert_eq!(
            status_error(StatusCode::TOO_MANY_REQUESTS, &h),
            TutorError::RateLimited {
                retry_after_s: None
            }
        );
        assert_eq!(
            status_error(StatusCode::BAD_GATEWAY, &h),
            TutorError::Server { status: 502 }
        );
        assert_eq!(
            status_error(StatusCode::NOT_FOUND, &h),
            TutorError::BadRequest { status: 404 }
        );
        let mut h = reqwest::header::HeaderMap::new();
        h.insert(reqwest::header::RETRY_AFTER, "17".parse().unwrap());
        assert_eq!(
            status_error(StatusCode::TOO_MANY_REQUESTS, &h),
            TutorError::RateLimited {
                retry_after_s: Some(17)
            }
        );
    }
}
