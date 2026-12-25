//! Guided lessons (ADR 0050): one per Learn topic, written as `lesson.json` and kept in
//! content.db as written (both languages); localized at read time. A lesson holds texts and
//! names stretches of the topic's tracer run; it never holds drawings.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::content::UiLang;

/// A text in both content languages.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackText {
    pub en: String,
    pub es: String,
}

impl PackText {
    fn into(self, lang: UiLang) -> String {
        if lang == UiLang::Es { self.es } else { self.en }
    }
}

/// What a lesson step is for; the app translates it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "lowercase")]
pub enum LessonTag {
    Idea,
    How,
    Key,
    Try,
    Trap,
    Cost,
}

/// One narration key, or several (the first step matching any of them counts).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PackKeys {
    One(String),
    Any(Vec<String>),
}

impl PackKeys {
    pub fn list(&self) -> &[String] {
        match self {
            Self::One(k) => std::slice::from_ref(k),
            Self::Any(ks) => ks,
        }
    }
}

fn first() -> i32 {
    1
}

/// A place in a tracer run, named by its narration key: "the `nth` step whose key is
/// `key`, then `offset` steps on". `-1` is the last one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackAnchor {
    pub key: PackKeys,
    #[serde(default = "first")]
    pub nth: i32,
    #[serde(default)]
    pub offset: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackStretch {
    pub from: PackAnchor,
    pub to: PackAnchor,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackPredict {
    pub options: Vec<PackText>,
    /// 0-based index into `options`.
    pub answer: u32,
    pub after: PackText,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackLessonStep {
    pub id: String,
    pub tag: LessonTag,
    pub title: PackText,
    pub body: PackText,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tip: Option<PackText>,
    /// What the previous step's button says after "Next: ".
    pub short: PackText,
    /// Another input than the lesson's.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input: Option<Vec<i64>>,
    pub play: PackStretch,
    /// Show only the steps with these narration keys.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub only: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub predict: Option<PackPredict>,
}

/// A number the texts use that the run never shows, with the reason it is true.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackFact {
    pub number: f64,
    pub why: String,
}

/// `lesson.json`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PackLesson {
    pub topic: String,
    pub version: u32,
    pub minutes: u32,
    pub input: Vec<i64>,
    pub steps: Vec<PackLessonStep>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub facts: Vec<PackFact>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LessonAnchor {
    pub keys: Vec<String>,
    pub nth: i32,
    pub offset: i32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LessonQuestion {
    pub options: Vec<String>,
    pub answer: u32,
    pub after: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LessonStep {
    pub id: String,
    pub tag: LessonTag,
    pub title: String,
    pub body: String,
    pub tip: Option<String>,
    pub short: String,
    /// The input this step's run uses (the lesson's, unless the step has its own).
    pub input: Vec<i64>,
    pub from: LessonAnchor,
    pub to: LessonAnchor,
    pub only: Option<Vec<String>>,
    pub question: Option<LessonQuestion>,
}

/// A topic's guided lesson in one language.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Lesson {
    pub minutes: u32,
    pub steps: Vec<LessonStep>,
}

impl PackLesson {
    pub fn localize(self, lang: UiLang) -> Lesson {
        let anchor = |a: PackAnchor| LessonAnchor {
            keys: a.key.list().to_vec(),
            nth: a.nth,
            offset: a.offset,
        };
        let input = self.input;
        Lesson {
            minutes: self.minutes,
            steps: self
                .steps
                .into_iter()
                .map(|s| LessonStep {
                    id: s.id,
                    tag: s.tag,
                    title: s.title.into(lang),
                    body: s.body.into(lang),
                    tip: s.tip.map(|t| t.into(lang)),
                    short: s.short.into(lang),
                    input: s.input.unwrap_or_else(|| input.clone()),
                    from: anchor(s.play.from),
                    to: anchor(s.play.to),
                    only: s.only,
                    question: s.predict.map(|q| LessonQuestion {
                        options: q.options.into_iter().map(|o| o.into(lang)).collect(),
                        answer: q.answer,
                        after: q.after.into(lang),
                    }),
                })
                .collect(),
        }
    }
}

/// The setting with the lesson progress: `{ "<topic>": { "step": 3, "done": false } }`.
pub const LESSONS_SETTING: &str = "learn.lessons";
/// The most topics a saved progress may hold.
const MAX_LESSONS: usize = 1000;
/// Lessons have at most 8 steps (`docs/lesson-format.md`).
const LAST_STEP: u32 = 7;

/// How far a lesson was read: the step on screen (from 0), and whether it was finished.
/// Ordered by how far: finished first, then the step.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
struct LessonProgress {
    done: bool,
    step: u32,
}

fn parse_lessons(v: &Value) -> Option<BTreeMap<String, LessonProgress>> {
    let m: BTreeMap<String, LessonProgress> = serde_json::from_value(v.clone()).ok()?;
    let slug = |s: &str| {
        !s.is_empty()
            && s.len() <= 64
            && s.bytes()
                .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
    };
    let ok = m.len() <= MAX_LESSONS && m.iter().all(|(k, p)| slug(k) && p.step <= LAST_STEP);
    ok.then_some(m)
}

/// Whether an import may store this value as [`LESSONS_SETTING`].
pub fn valid_lessons(v: &Value) -> bool {
    parse_lessons(v).is_some()
}

/// Both machines' progress, the farther one per topic. An unreadable side is ignored.
pub fn merge_lessons(ours: &Value, theirs: &Value) -> Value {
    let mut all = parse_lessons(ours).unwrap_or_default();
    for (topic, p) in parse_lessons(theirs).unwrap_or_default() {
        all.entry(topic)
            .and_modify(|old| *old = (*old).max(p))
            .or_insert(p);
    }
    serde_json::to_value(all).unwrap_or_else(|_| ours.clone())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn progress_is_checked_strictly() {
        assert!(valid_lessons(&json!({})));
        assert!(valid_lessons(
            &json!({"quick-sort": {"step": 7, "done": true}})
        ));
        for bad in [
            json!([]),
            json!("x"),
            json!({"quick-sort": 3}),
            json!({"quick-sort": {"step": 3}}),
            json!({"quick-sort": {"step": 8, "done": false}}),
            json!({"quick-sort": {"step": -1, "done": false}}),
            json!({"quick-sort": {"step": 1.5, "done": false}}),
            json!({"quick-sort": {"step": 1, "done": false, "x": 1}}),
            json!({"Quick Sort": {"step": 1, "done": false}}),
        ] {
            assert!(!valid_lessons(&bad), "{bad}");
        }
    }

    #[test]
    fn merging_keeps_the_farther_one() {
        let ours = json!({
            "a": {"step": 3, "done": false}, "b": {"step": 1, "done": true}, "c": {"step": 5, "done": false}
        });
        let theirs = json!({
            "a": {"step": 4, "done": false}, "b": {"step": 6, "done": false}, "d": {"step": 0, "done": false}
        });
        let both = json!({
            "a": {"step": 4, "done": false}, "b": {"step": 1, "done": true},
            "c": {"step": 5, "done": false}, "d": {"step": 0, "done": false}
        });
        assert_eq!(merge_lessons(&ours, &theirs), both);
        assert_eq!(merge_lessons(&theirs, &ours), both);
        assert_eq!(merge_lessons(&json!("broken"), &theirs), theirs);
    }
}
