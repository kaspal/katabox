//! `katabox://` links (ADR 0044): KataBox Arch (and anything else on the machine) can open a
//! Learn topic or a problem. Pure: the desktop shell reads the link from the command line
//! (first launch) or from the single-instance callback (a running app), and routes what this
//! accepts. Exactly two shapes are accepted, with slugs `[a-z0-9-]+`:
//!
//! - `katabox://learn/<subject>/<topic>`
//! - `katabox://problem/<id>`
//!
//! Anything else (another host, more or fewer segments, a query or fragment, percent
//! encoding, `..`, upper case, a trailing slash, an over-long link) is refused; the shell
//! logs it and does nothing. A known shape with an unknown id still routes: the page shows
//! its ordinary "not found".

use serde::Serialize;

/// The scheme, without `://`.
pub const SCHEME: &str = "katabox";
/// Longer links are refused before any parsing.
pub const MAX_LINK_LEN: usize = 256;
/// The longest slug accepted.
pub const MAX_SLUG_LEN: usize = 100;

/// Where a link goes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LinkTarget {
    Learn { subject: String, topic: String },
    Problem { id: String },
}

fn slug(s: &str) -> Option<String> {
    let ok = !s.is_empty()
        && s.len() <= MAX_SLUG_LEN
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
    ok.then(|| s.to_owned())
}

/// The link's target, or `None` when it is not exactly one of the accepted shapes.
pub fn parse_link(raw: &str) -> Option<LinkTarget> {
    if raw.len() > MAX_LINK_LEN {
        return None;
    }
    // The scheme is case-insensitive (URLs), the rest is not.
    let (scheme, rest) = raw.split_once("://")?;
    if !scheme.eq_ignore_ascii_case(SCHEME) {
        return None;
    }
    let parts: Vec<&str> = rest.split('/').collect();
    match parts.as_slice() {
        ["learn", subject, topic] => Some(LinkTarget::Learn {
            subject: slug(subject)?,
            topic: slug(topic)?,
        }),
        ["problem", id] => Some(LinkTarget::Problem { id: slug(id)? }),
        _ => None,
    }
}

/// The first command-line argument that looks like a link (`katabox:` in any case), if any.
/// Windows starts the app as `"<exe>" "<link>"`; other arguments are ignored.
pub fn link_arg<I, S>(args: I) -> Option<String>
where
    I: IntoIterator<Item = S>,
    S: AsRef<str>,
{
    args.into_iter().map(|a| a.as_ref().to_owned()).find(|a| {
        a.get(..SCHEME.len() + 1)
            .is_some_and(|p| p.eq_ignore_ascii_case("katabox:"))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn learn(s: &str, t: &str) -> Option<LinkTarget> {
        Some(LinkTarget::Learn {
            subject: s.into(),
            topic: t.into(),
        })
    }

    #[test]
    fn accepts_the_two_shapes() {
        assert_eq!(
            parse_link("katabox://learn/searching/binary-search"),
            learn("searching", "binary-search")
        );
        assert_eq!(
            parse_link("katabox://problem/two-sum"),
            Some(LinkTarget::Problem {
                id: "two-sum".into()
            })
        );
        // The scheme only is case-insensitive; digits are slugs too.
        assert_eq!(
            parse_link("KataBox://problem/3sum-2"),
            Some(LinkTarget::Problem {
                id: "3sum-2".into()
            })
        );
    }

    #[test]
    fn refuses_everything_else() {
        for bad in [
            "",
            "katabox:",
            "katabox://",
            "katabox:problem/two-sum",
            "katabox:/problem/two-sum",
            "katabox://problem",
            "katabox://problem/",
            "katabox://problem/two-sum/",
            "katabox://problem/two-sum/extra",
            "katabox://learn/searching",
            "katabox://learn/searching/binary-search/x",
            "katabox://settings",
            "katabox://problems/two-sum",
            "katabox://evil.example/problem/two-sum",
            "katabox://problem/Two-Sum",
            "katabox://problem/two_sum",
            "katabox://problem/two-sum?x=1",
            "katabox://problem/two-sum#top",
            "katabox://problem/..",
            "katabox://learn/../problem",
            "katabox://learn/searching/..%2F..%2Fsettings",
            "katabox://learn/searching%2Fbinary-search",
            "katabox://problem/two%2dsum",
            "katabox://problem/two sum",
            "katabox://problem/two\\sum",
            "katabox://problem//two-sum",
            "http://problem/two-sum",
            "file:///C:/Windows",
            "katabox://problem/tw\u{f6}-sum",
        ] {
            assert_eq!(parse_link(bad), None, "{bad:?}");
        }
    }

    #[test]
    fn refuses_long_input() {
        let id = "a".repeat(MAX_SLUG_LEN + 1);
        assert_eq!(parse_link(&format!("katabox://problem/{id}")), None);
        let ok = "a".repeat(MAX_SLUG_LEN);
        assert!(parse_link(&format!("katabox://problem/{ok}")).is_some());
        let huge = format!("katabox://learn/{}/{}", "a".repeat(200), "b".repeat(200));
        assert_eq!(parse_link(&huge), None);
        assert_eq!(parse_link(&"katabox://".repeat(10_000)), None);
    }

    #[test]
    fn finds_the_link_argument() {
        assert_eq!(
            link_arg([
                "C:\\KataBox\\katabox-desktop.exe",
                "katabox://problem/two-sum"
            ]),
            Some("katabox://problem/two-sum".into())
        );
        assert_eq!(link_arg(["katabox-desktop", "--uninstall-cleanup"]), None);
        assert_eq!(
            link_arg(["x", "KATABOX://problem/a"]),
            Some("KATABOX://problem/a".into())
        );
        assert_eq!(link_arg(Vec::<String>::new()), None);
    }
}
