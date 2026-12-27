//! The day a Learn topic was first watched to its end (ADR 0052): one setting beside
//! `learn.viewed`, written by the app from the user's local date. Topics watched before it
//! existed have an order but no day, and none is ever made up for them.

use std::collections::BTreeMap;

use kb_core::Day;
use serde_json::Value;

/// `{ "<topic>": "YYYY-MM-DD" }`.
pub const WATCHED_SETTING: &str = "learn.watched_on";
/// The most topics it may hold.
const MAX_TOPICS: usize = 1000;

/// Topic → day; `None` when the value has another shape.
pub fn parse_watched(v: &Value) -> Option<BTreeMap<String, Day>> {
    let raw: BTreeMap<String, String> = serde_json::from_value(v.clone()).ok()?;
    if raw.len() > MAX_TOPICS {
        return None;
    }
    raw.into_iter()
        .map(|(topic, day)| {
            let slug = !topic.is_empty()
                && topic.len() <= 64
                && topic
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-');
            Some((topic, day.parse::<Day>().ok()?)).filter(|_| slug)
        })
        .collect()
}

/// Whether an import may store this value as [`WATCHED_SETTING`].
pub fn valid_watched(v: &Value) -> bool {
    parse_watched(v).is_some()
}

/// Both machines' days, the earlier one per topic. An unreadable side is ignored.
pub fn merge_watched(ours: &Value, theirs: &Value) -> Value {
    let mut all = parse_watched(ours).unwrap_or_default();
    for (topic, day) in parse_watched(theirs).unwrap_or_default() {
        all.entry(topic)
            .and_modify(|old| *old = (*old).min(day))
            .or_insert(day);
    }
    let text: BTreeMap<String, String> = all.into_iter().map(|(t, d)| (t, d.to_string())).collect();
    serde_json::to_value(text).unwrap_or_else(|_| ours.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn days_are_checked_strictly() {
        assert!(valid_watched(&json!({})));
        assert!(valid_watched(&json!({"quick-sort": "2026-12-26"})));
        for bad in [
            json!([]),
            json!("x"),
            json!({"quick-sort": 3}),
            json!({"quick-sort": "2026-02-30"}),
            json!({"quick-sort": "yesterday"}),
            json!({"Quick Sort": "2026-12-26"}),
            json!({"": "2026-12-26"}),
        ] {
            assert!(!valid_watched(&bad), "{bad}");
        }
    }

    #[test]
    fn merging_keeps_the_earlier_day() {
        let ours = json!({"a": "2026-12-20", "b": "2026-12-01"});
        let theirs = json!({"a": "2026-12-10", "b": "2026-12-05", "c": "2026-12-26"});
        let both = json!({"a": "2026-12-10", "b": "2026-12-01", "c": "2026-12-26"});
        assert_eq!(merge_watched(&ours, &theirs), both);
        assert_eq!(merge_watched(&theirs, &ours), both);
        assert_eq!(merge_watched(&json!(5), &theirs), theirs);
    }
}
