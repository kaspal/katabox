//! Where the user stands with every Learn topic (ADR 0052), for the map and the topic
//! lists. It only joins what exists: `learn.viewed`, the topics' linked problems, their
//! solved state, and the Rusty list's own rule ([`crate::kata::is_rusty`]).

use std::collections::{HashMap, HashSet};

use kb_store::{LearnTopicSummary, ProblemStatus, ProblemSummary, UiLang, WATCHED_SETTING};
use serde::Serialize;

use crate::kata::is_rusty;
use crate::{App, Result};

/// How far one topic is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(rename_all = "snake_case")]
pub enum TopicProgress {
    /// Not watched yet.
    ToCome,
    /// Watched to the end; none of its problems is solved (or it has none).
    Watched,
    /// Watched, and at least one of its problems is solved.
    Solved,
    /// Watched, and one of its solved problems is on the Rusty list.
    Rusty,
    /// The next topic on the user's path.
    Next,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TopicState {
    pub topic: String,
    pub subject: String,
    pub state: TopicProgress,
    /// Its place in the order the topics were watched, from 0.
    pub order: Option<u32>,
    /// The day it was watched (`YYYY-MM-DD`), when it is known.
    pub watched_on: Option<String>,
    /// Its linked problems in the catalogue, and how many of them are solved.
    pub problems: u32,
    pub solved: u32,
    /// The guided lesson's length and number of steps.
    pub minutes: Option<u32>,
    pub steps: Option<u32>,
}

/// One topic's state. Only a watched topic can be solved or rusty; `next` is a topic that
/// is not finished yet, so it counts before "watched".
fn progress(watched: bool, solved: usize, rusty: bool, next: bool) -> TopicProgress {
    match (watched, solved) {
        (true, 1..) if rusty => TopicProgress::Rusty,
        (true, 1..) => TopicProgress::Solved,
        _ if next => TopicProgress::Next,
        (true, 0) => TopicProgress::Watched,
        (false, _) => TopicProgress::ToCome,
    }
}

pub(crate) fn topic_states(
    topics: &[LearnTopicSummary],
    problems: &[ProblemSummary],
    viewed: &[String],
    rusty: &HashSet<String>,
    next: Option<&str>,
) -> Vec<TopicState> {
    let status: HashMap<&str, Option<ProblemStatus>> =
        problems.iter().map(|p| (p.id.as_str(), p.status)).collect();
    topics
        .iter()
        .map(|t| {
            let linked: Vec<&str> = t
                .problems
                .iter()
                .map(String::as_str)
                .filter(|p| status.contains_key(p))
                .collect();
            let solved: Vec<&str> = linked
                .iter()
                .copied()
                .filter(|p| status[p] == Some(ProblemStatus::Solved))
                .collect();
            let order = viewed.iter().position(|v| v == &t.id);
            TopicState {
                topic: t.id.clone(),
                subject: t.subject.clone(),
                state: progress(
                    order.is_some(),
                    solved.len(),
                    solved.iter().any(|p| rusty.contains(*p)),
                    next == Some(t.id.as_str()),
                ),
                order: order.and_then(|k| u32::try_from(k).ok()),
                watched_on: None,
                problems: u32::try_from(linked.len()).unwrap_or(u32::MAX),
                solved: u32::try_from(solved.len()).unwrap_or(u32::MAX),
                minutes: None,
                steps: None,
            }
        })
        .collect()
}

impl App {
    /// Every topic's state, in the catalogue's order. `next` is the next topic of the path
    /// the user follows (the path rules live in the app's Home).
    pub async fn learn_states(&self, next: Option<&str>, lang: UiLang) -> Result<Vec<TopicState>> {
        let (topics, problems) = self.learn_link_data(lang).await?;
        let viewed: Vec<String> = match self.get_setting("learn.viewed").await? {
            Some(v) => serde_json::from_value(v).unwrap_or_default(),
            None => Vec::new(),
        };
        let days = self
            .get_setting(WATCHED_SETTING)
            .await?
            .and_then(|v| kb_store::watched::parse_watched(&v))
            .unwrap_or_default();
        let solved: Vec<&str> = problems
            .iter()
            .filter(|p| p.status == Some(ProblemStatus::Solved))
            .map(|p| p.id.as_str())
            .collect();
        let running = self.running_kata().await?.map(|s| s.started_at);
        let rusty: HashSet<String> = self
            .rusty_of(&solved, running)
            .await?
            .into_iter()
            .filter(|(_, score)| is_rusty(*score))
            .map(|(id, _)| id)
            .collect();
        let sizes = self.store.content.lesson_sizes().await?;
        let mut out = topic_states(&topics, &problems, &viewed, &rusty, next);
        for s in &mut out {
            // A day alone never makes a topic watched.
            if s.order.is_some() {
                s.watched_on = days.get(&s.topic).map(ToString::to_string);
            }
            if let Some((minutes, steps)) = sizes.get(&s.topic) {
                s.minutes = Some(*minutes);
                s.steps = Some(*steps);
            }
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use kb_core::{Difficulty, ProblemMode};

    fn topic(id: &str, problems: &[&str]) -> LearnTopicSummary {
        LearnTopicSummary {
            id: id.into(),
            subject: "s".into(),
            title: id.into(),
            tags: vec![],
            problems: problems.iter().map(|p| p.to_string()).collect(),
        }
    }

    fn problem(id: &str, status: Option<ProblemStatus>) -> ProblemSummary {
        ProblemSummary {
            id: id.into(),
            title: id.into(),
            difficulty: Difficulty::Easy,
            pattern: "p".into(),
            rank: 1,
            mode: ProblemMode::Function,
            tags: vec![],
            status,
            fix: false,
            pack: None,
        }
    }

    #[test]
    fn a_state_joins_watching_solving_rust_and_the_path() {
        use TopicProgress::*;
        let solved = Some(ProblemStatus::Solved);
        let topics = [
            topic("new", &["a"]),
            topic("seen", &["a", "gone"]),
            topic("alone", &[]),
            topic("done", &["a", "b"]),
            topic("old", &["b", "c"]),
            topic("unseen-solved", &["b"]),
            topic("next", &["a"]),
            topic("next-seen", &["a"]),
        ];
        let problems = [
            problem("a", Some(ProblemStatus::Attempted)),
            problem("b", solved),
            problem("c", solved),
        ];
        let viewed: Vec<String> = ["old", "done", "alone", "seen", "next-seen"]
            .map(String::from)
            .into();
        let rusty = HashSet::from(["c".to_string()]);
        let of = |next| {
            topic_states(&topics, &problems, &viewed, &rusty, next)
                .into_iter()
                .map(|s| (s.topic, s.state, s.order, s.solved, s.problems))
                .collect::<Vec<_>>()
        };
        assert_eq!(
            of(Some("next")),
            [
                ("new".into(), ToCome, None, 0, 1),
                ("seen".into(), Watched, Some(3), 0, 1),
                ("alone".into(), Watched, Some(2), 0, 0),
                ("done".into(), Solved, Some(1), 1, 2),
                ("old".into(), Rusty, Some(0), 2, 2),
                ("unseen-solved".into(), ToCome, None, 1, 1),
                ("next".into(), Next, None, 0, 1),
                ("next-seen".into(), Watched, Some(4), 0, 1),
            ]
        );
        // A topic watched but not solved is still the path's next one.
        assert_eq!(of(Some("next-seen"))[7].1, Next);
        // A finished one never is.
        assert_eq!(of(Some("done"))[3].1, Solved);
    }
}
