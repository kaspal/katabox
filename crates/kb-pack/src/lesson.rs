//! `lesson.json`, a topic's guided lesson (ADR 0050, `docs/lesson-format.md`): the structure
//! and the text limits. What needs the tracer (anchors, numbers, stretch lengths) is checked
//! by Vitest (`apps/desktop/src/learn/lesson/lessons.test.ts`).

use std::collections::BTreeSet;

use kb_store::lesson::{PackAnchor, PackLesson, PackText};

/// The longest texts, in characters, so a step fits beside the picture.
const TITLE: usize = 34;
const BODY: usize = 190;
const TIP: usize = 110;
const SHORT: usize = 22;
const OPTION: usize = 24;

fn kebab(s: &str) -> bool {
    !s.is_empty()
        && s.chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
}

/// Parse and check a topic's lesson. Every problem found is one line.
pub fn read_lesson(text: &str, topic: &str) -> Result<PackLesson, Vec<String>> {
    let l: PackLesson =
        serde_json::from_str(text).map_err(|e| vec![format!("lesson.json: {e}")])?;
    let mut errors = Vec::new();
    let mut bad = |m: String| errors.push(format!("lesson.json: {m}"));
    if l.topic != topic {
        bad(format!("topic {:?} does not match the folder", l.topic));
    }
    if l.version != 1 {
        bad(format!("version {} is not 1", l.version));
    }
    if !(1..=10).contains(&l.minutes) {
        bad("minutes: 1 to 10".into());
    }
    if !(5..=8).contains(&l.steps.len()) {
        bad(format!("5 to 8 steps, found {}", l.steps.len()));
    }
    let mut ids = BTreeSet::new();
    for s in &l.steps {
        let id = &s.id;
        if !kebab(id) || !ids.insert(id.as_str()) {
            bad(format!("step id {id:?} is not unique kebab-case"));
        }
        let mut text = |what: &str, t: &PackText, max: usize| {
            for (lang, v) in [("en", &t.en), ("es", &t.es)] {
                let n = v.chars().count();
                if v.trim().is_empty() || n > max {
                    bad(format!(
                        "{id}: {what} ({lang}) needs 1 to {max} characters, has {n}"
                    ));
                }
            }
        };
        text("title", &s.title, TITLE);
        text("body", &s.body, BODY);
        text("short", &s.short, SHORT);
        if let Some(t) = &s.tip {
            text("tip", t, TIP);
        }
        if let Some(q) = &s.predict {
            for o in &q.options {
                text("option", o, OPTION);
            }
            text("after", &q.after, BODY);
            if !(2..=3).contains(&q.options.len()) {
                bad(format!("{id}: a question has 2 or 3 options"));
            }
            if q.answer as usize >= q.options.len() {
                bad(format!("{id}: answer {} is not an option", q.answer));
            }
        }
        let anchor_ok = |a: &PackAnchor| {
            a.nth != 0 && !a.key.list().is_empty() && a.key.list().iter().all(|k| !k.is_empty())
        };
        if !anchor_ok(&s.play.from) || !anchor_ok(&s.play.to) {
            bad(format!("{id}: an anchor needs a key, and nth is never 0"));
        }
        if s.only.as_ref().is_some_and(|k| k.is_empty()) {
            bad(format!("{id}: `only` is empty"));
        }
    }
    for f in &l.facts {
        if f.why.trim().is_empty() {
            bad(format!("the fact {} needs a reason", f.number));
        }
    }
    if errors.is_empty() {
        Ok(l)
    } else {
        Err(errors)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> serde_json::Value {
        serde_json::from_str(include_str!(
            "../../../content/learn/sorting/quick-sort/lesson.json"
        ))
        .unwrap()
    }

    fn check(edit: impl Fn(&mut serde_json::Value)) -> String {
        let mut v = sample();
        edit(&mut v);
        match read_lesson(&v.to_string(), "quick-sort") {
            Ok(_) => String::new(),
            Err(e) => e.join("\n"),
        }
    }

    #[test]
    fn a_lesson_is_checked() {
        assert_eq!(check(|_| ()), "");
        assert!(check(|v| v["topic"] = "bubble-sort".into()).contains("does not match the folder"));
        assert!(check(|v| v["version"] = 2.into()).contains("version 2"));
        assert!(check(|v| v["extra"] = 1.into()).contains("unknown field"));
        assert!(check(|v| v["minutes"] = 11.into()).contains("minutes"));
        assert!(check(|v| v["steps"].as_array_mut().unwrap().truncate(4)).contains("5 to 8 steps"));
        assert!(check(|v| v["steps"][1]["id"] = v["steps"][0]["id"].clone()).contains("unique"));
        assert!(check(|v| v["steps"][0]["tag"] = "fun".into()).contains("unknown variant"));
        assert!(
            check(|v| {
                v["steps"][0]["title"].as_object_mut().unwrap().remove("es");
            })
            .contains("missing field `es`")
        );
        assert!(
            check(|v| v["steps"][0]["title"]["es"] = "ñ".repeat(35).into())
                .contains("title (es) needs 1 to 34 characters, has 35")
        );
        assert_eq!(
            check(|v| v["steps"][0]["title"]["es"] = "ñ".repeat(34).into()),
            "",
            "characters, not bytes"
        );
        assert!(check(|v| v["steps"][0]["play"]["from"]["nth"] = 0.into()).contains("anchor"));
        let q = sample()["steps"]
            .as_array()
            .unwrap()
            .iter()
            .position(|s| s.get("predict").is_some())
            .unwrap();
        assert!(check(|v| v["steps"][q]["predict"]["answer"] = 3.into()).contains("not an option"));
    }
}
