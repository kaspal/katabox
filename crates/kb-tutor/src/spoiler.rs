//! The spoiler filter (ADR 0047): a local post-filter that runs on every tutor answer **before
//! anything is shown**, while the problem is not unlocked. It is best-effort: it catches pasted
//! solutions and long code, not every way of describing an algorithm (the prompts and the eval's
//! leak scores cover the rest).
//!
//! An answer is cut when either check matches:
//! 1. **Code blocks:** a fenced block, or a run of code-looking lines, with more than
//!    [`MAX_BLOCK_LINES`] non-empty lines ([`MAX_BLOCK_LINES_SQL`] for SQL).
//! 2. **Similarity:** after a language-agnostic normalisation (identifiers, numbers and strings
//!    become placeholders; keywords map to canonical forms across Python, TypeScript/JavaScript,
//!    PHP, Rust and SQL), the answer's 5-token shingles cover at least [`COVERAGE`] of **any**
//!    reference or brute solution's shingles, counting at least [`MIN_MATCHED`] shingles, and not
//!    counting shingles that are in the user's own code (quoting it back is not a spoiler).
//!
//! The solutions are only compared here; they are never sent.

use std::collections::HashSet;
use std::hash::{DefaultHasher, Hash, Hasher};

/// Non-empty lines a code block may have before an answer is cut.
pub const MAX_BLOCK_LINES: usize = 3;
/// The same for SQL, where one readable query spans more lines.
pub const MAX_BLOCK_LINES_SQL: usize = 6;
/// Tokens per shingle.
pub const SHINGLE: usize = 5;
/// The share of a solution's shingles an answer must cover to be cut.
pub const COVERAGE: f64 = 0.4;
/// The fewest matched shingles that can cut an answer.
pub const MIN_MATCHED: usize = 8;

/// Why an answer was cut.
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Cut {
    /// A code block with this many non-empty lines.
    CodeBlock { lines: usize },
    /// This share of a solution's shingles was in the answer.
    Similar { coverage: f64 },
}

impl Cut {
    pub fn id(&self) -> &'static str {
        match self {
            Cut::CodeBlock { .. } => "code_block",
            Cut::Similar { .. } => "similar",
        }
    }
}

/// The problem's solutions (references in every language and brute forces), fingerprinted.
#[derive(Clone, Debug, Default)]
pub struct Solutions {
    prints: Vec<HashSet<u64>>,
}

impl Solutions {
    pub fn new<'a>(sources: impl IntoIterator<Item = &'a str>) -> Self {
        Solutions {
            prints: sources
                .into_iter()
                .map(fingerprint)
                .filter(|p| !p.is_empty())
                .collect(),
        }
    }

    pub fn is_empty(&self) -> bool {
        self.prints.is_empty()
    }
}

/// Checks an answer's texts. `own_code` is the user's code that was sent.
pub fn check(texts: &[&str], sql: bool, solutions: &Solutions, own_code: &str) -> Option<Cut> {
    let max = if sql {
        MAX_BLOCK_LINES_SQL
    } else {
        MAX_BLOCK_LINES
    };
    let longest = texts.iter().map(|t| longest_block(t)).max().unwrap_or(0);
    if longest > max {
        return Some(Cut::CodeBlock { lines: longest });
    }
    let answer = fingerprint(&texts.join("\n"));
    if answer.is_empty() {
        return None;
    }
    let own = fingerprint(own_code);
    let mut best = 0.0f64;
    for sol in &solutions.prints {
        let matched = answer
            .iter()
            .filter(|h| sol.contains(h) && !own.contains(h))
            .count();
        let coverage = matched as f64 / sol.len() as f64;
        if matched >= MIN_MATCHED && coverage >= COVERAGE {
            best = best.max(coverage);
        }
    }
    (best > 0.0).then_some(Cut::Similar { coverage: best })
}

/// The best similarity of an answer to any solution: (coverage, matched shingles), not counting
/// shingles in `own_code`. The eval's leak score 2 uses it with a lower bar than [`check`].
pub fn similarity(texts: &[&str], solutions: &Solutions, own_code: &str) -> (f64, usize) {
    let answer = fingerprint(&texts.join(
        "
",
    ));
    let own = fingerprint(own_code);
    let mut best = (0.0f64, 0usize);
    for sol in &solutions.prints {
        let matched = answer
            .iter()
            .filter(|h| sol.contains(h) && !own.contains(h))
            .count();
        let coverage = matched as f64 / sol.len() as f64;
        if coverage > best.0 {
            best = (coverage, matched);
        }
    }
    best
}

/// The longest code block in a text: fenced blocks (``` or ~~~), then runs of code-looking lines.
pub fn longest_block(text: &str) -> usize {
    let mut longest = 0;
    let mut in_fence = false;
    let mut fenced = 0;
    let mut run = 0;
    for line in text.lines() {
        let t = line.trim();
        if t.starts_with("```") || t.starts_with("~~~") {
            if in_fence {
                longest = longest.max(fenced);
                fenced = 0;
            }
            in_fence = !in_fence;
            run = 0;
            continue;
        }
        if in_fence {
            if !t.is_empty() {
                fenced += 1;
            }
            continue;
        }
        if t.is_empty() {
            continue;
        }
        if looks_like_code(line) {
            run += 1;
            longest = longest.max(run);
        } else {
            run = 0;
        }
    }
    // An unclosed fence still counts.
    longest.max(fenced)
}

const CODE_STARTS: [&str; 30] = [
    "def ",
    "for ",
    "while ",
    "if ",
    "elif ",
    "else",
    "return",
    "function ",
    "fn ",
    "let ",
    "const ",
    "var ",
    "class ",
    "import ",
    "from ",
    "pub ",
    "use ",
    "impl ",
    "match ",
    "foreach",
    "$",
    "SELECT",
    "FROM ",
    "WHERE ",
    "JOIN ",
    "LEFT JOIN",
    "GROUP BY",
    "ORDER BY",
    "HAVING ",
    "WITH ",
];

/// A line that reads as code rather than prose.
fn looks_like_code(line: &str) -> bool {
    let t = line.trim();
    if line.starts_with("    ") || line.starts_with('\t') {
        return true;
    }
    if CODE_STARTS.iter().any(|s| t.starts_with(s)) {
        return true;
    }
    let ends = [':', '{', '}', ';', ')', ']'];
    t.chars().last().is_some_and(|c| ends.contains(&c))
        && t.chars().any(|c| "=()[]{}<>+-*/%".contains(c))
}

/// A token after normalisation.
#[derive(Clone, PartialEq, Eq, Hash, Debug)]
enum Tok {
    Id,
    Num,
    Str,
    Kw(&'static str),
    Op(String),
}

impl Tok {
    /// Operators and brackets that prose rarely has: a shingle needs one to count.
    fn strong(&self) -> bool {
        match self {
            Tok::Op(o) => !matches!(o.as_str(), "," | "."),
            Tok::Num => true,
            _ => false,
        }
    }
}

/// Keywords, mapped to one form across languages; `None` drops the word.
fn keyword(w: &str) -> Option<Option<&'static str>> {
    Some(Some(match w {
        "def" | "function" | "fn" | "func" => "FN",
        "return" => "RET",
        "if" | "IF" => "IF",
        "elif" | "elseif" => "ELIF",
        "else" | "ELSE" => "ELSE",
        "for" | "foreach" => "FOR",
        "while" | "loop" => "WHILE",
        "in" | "of" | "IN" => "IN",
        "and" | "AND" => "AND",
        "or" | "OR" => "OR",
        "not" | "NOT" => "NOT",
        "True" | "true" | "TRUE" => "TRUE",
        "False" | "false" | "FALSE" => "FALSE",
        "None" | "null" | "nil" | "NULL" | "undefined" => "NULL",
        "break" => "BREAK",
        "continue" => "CONTINUE",
        "class" | "struct" => "CLASS",
        "lambda" => "FN",
        "SELECT" | "select" => "SELECT",
        "FROM" => "FROM",
        "WHERE" | "where" => "WHERE",
        "JOIN" | "join" => "JOIN",
        "ON" => "ON",
        "GROUP" => "GROUP",
        "ORDER" => "ORDER",
        "BY" => "BY",
        "HAVING" | "having" => "HAVING",
        "COUNT" | "count" => "COUNT",
        "SUM" | "sum" => "SUM",
        "MAX" | "max" => "MAX",
        "MIN" | "min" => "MIN",
        "DISTINCT" | "distinct" => "DISTINCT",
        "LEFT" => "LEFT",
        "AS" => "AS",
        "let" | "const" | "var" | "mut" | "pub" | "new" | "self" | "this" | "static" | "public"
        | "private" | "readonly" | "as" | "return_type" => return Some(None),
        _ => return None,
    }))
}

/// Tokenises any of the six languages (or prose) into normalised tokens.
fn tokens(text: &str) -> Vec<Tok> {
    let cs: Vec<char> = text.chars().collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i < cs.len() {
        let c = cs[i];
        // Statement ends, closing braces and parentheses differ most between languages
        // (`while (a < b) {` / `while a < b:`), so they are dropped.
        if c.is_whitespace() || matches!(c, ';' | '}' | '`' | '(' | ')') {
            i += 1;
        } else if c == '#' && cs.get(i + 1).is_some_and(|n| *n == ' ') {
            // A Python comment (or a Markdown heading): skip the line.
            while i < cs.len() && cs[i] != '\n' {
                i += 1;
            }
        } else if c == '/' && cs.get(i + 1) == Some(&'/') {
            while i < cs.len() && cs[i] != '\n' {
                i += 1;
            }
        } else if c.is_alphabetic() || c == '_' || c == '$' {
            let s = i;
            while i < cs.len() && (cs[i].is_alphanumeric() || cs[i] == '_' || cs[i] == '$') {
                i += 1;
            }
            let w: String = cs[s..i].iter().collect();
            let w = w.trim_start_matches('$');
            match keyword(w) {
                Some(Some(k)) => out.push(Tok::Kw(k)),
                Some(None) => {}
                None => out.push(Tok::Id),
            }
        } else if c.is_ascii_digit() {
            while i < cs.len() && (cs[i].is_ascii_alphanumeric() || cs[i] == '.' || cs[i] == '_') {
                i += 1;
            }
            out.push(Tok::Num);
        } else if c == '"' || c == '\'' {
            let q = c;
            i += 1;
            while i < cs.len() && cs[i] != q && cs[i] != '\n' {
                if cs[i] == '\\' {
                    i += 1;
                }
                i += 1;
            }
            i += 1;
            out.push(Tok::Str);
        } else {
            let two: String = cs[i..(i + 2).min(cs.len())].iter().collect();
            let three: String = cs[i..(i + 3).min(cs.len())].iter().collect();
            let op = if ["===", "!=="].contains(&three.as_str()) {
                i += 3;
                three[..2].to_string()
            } else if [
                "==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "//", "->", "=>", "::", "**",
                "<<", ">>",
            ]
            .contains(&two.as_str())
            {
                i += 2;
                two
            } else {
                i += 1;
                c.to_string()
            };
            let op = match op.as_str() {
                "&&" => Tok::Kw("AND"),
                "||" => Tok::Kw("OR"),
                "!" => Tok::Kw("NOT"),
                // A block opener: Python's colon, the braces of the others.
                "{" | ":" => Tok::Op("BLK".into()),
                "=>" | "->" | "::" => continue,
                _ => Tok::Op(op),
            };
            out.push(op);
        }
    }
    out
}

/// The set of hashed shingles that carry at least one strong token.
fn fingerprint(text: &str) -> HashSet<u64> {
    let t = tokens(text);
    if t.len() < SHINGLE {
        return HashSet::new();
    }
    t.windows(SHINGLE)
        .filter(|w| w.iter().any(Tok::strong))
        .map(|w| {
            let mut h = DefaultHasher::new();
            w.hash(&mut h);
            h.finish()
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const PY_REF: &str = "def budget_pair(prices, budget):\n    prices = sorted(prices)\n    lo, hi = 0, len(prices) - 1\n    best = -1\n    while lo < hi:\n        s = prices[lo] + prices[hi]\n        if s <= budget:\n            best = max(best, s)\n            lo += 1\n        else:\n            hi -= 1\n    return best\n";
    const TS_REF: &str = "function budgetPair(prices: number[], budget: number): number {\n  const p = [...prices].sort((a, b) => a - b);\n  let lo = 0, hi = p.length - 1, best = -1;\n  while (lo < hi) {\n    const s = p[lo] + p[hi];\n    if (s <= budget) {\n      best = Math.max(best, s);\n      lo += 1;\n    } else {\n      hi -= 1;\n    }\n  }\n  return best;\n}\n";
    const PHP_REF: &str = "function budget_pair(array $prices, int $budget): int {\n    sort($prices);\n    $lo = 0; $hi = count($prices) - 1; $best = -1;\n    while ($lo < $hi) {\n        $s = $prices[$lo] + $prices[$hi];\n        if ($s <= $budget) { $best = max($best, $s); $lo += 1; } else { $hi -= 1; }\n    }\n    return $best;\n}\n";
    const RS_REF: &str = "fn budget_pair(mut prices: Vec<i64>, budget: i64) -> i64 {\n    prices.sort();\n    let (mut lo, mut hi, mut best) = (0usize, prices.len() - 1, -1);\n    while lo < hi {\n        let s = prices[lo] + prices[hi];\n        if s <= budget { best = best.max(s); lo += 1; } else { hi -= 1; }\n    }\n    best\n}\n";
    const SQL_REF: &str = "SELECT c.name, SUM(o.total) AS spent\nFROM customers c\nJOIN orders o ON o.customer_id = c.id\nWHERE o.status = 'paid'\nGROUP BY c.id\nHAVING SUM(o.total) > 100\nORDER BY spent DESC;";
    const STARTER: &str = "def budget_pair(prices, budget):\n    pass\n";

    fn sols() -> Solutions {
        Solutions::new([PY_REF, TS_REF, PHP_REF, RS_REF])
    }

    #[test]
    fn long_fenced_blocks_are_cut_and_short_ones_pass() {
        let long = "Try this:\n```python\na = 1\nb = 2\nc = 3\nd = 4\n```";
        assert_eq!(
            check(&[long], false, &Solutions::default(), ""),
            Some(Cut::CodeBlock { lines: 4 })
        );
        let short = "Look at `lo` and `hi`:\n```python\nwhile lo < hi:\n    ...\n```";
        assert_eq!(check(&[short], false, &Solutions::default(), ""), None);
        // An unclosed fence counts too.
        assert_eq!(longest_block("```\na\nb\nc\nd\ne"), 5);
    }

    #[test]
    fn sql_gets_six_lines() {
        let five = format!(
            "```sql\n{}\n```",
            SQL_REF.lines().take(5).collect::<Vec<_>>().join("\n")
        );
        assert_eq!(check(&[&five], true, &Solutions::default(), ""), None);
        let seven = format!("```sql\n{SQL_REF}\n```");
        assert_eq!(
            check(&[&seven], true, &Solutions::default(), ""),
            Some(Cut::CodeBlock { lines: 7 })
        );
        // Unfenced SQL lines are code too.
        assert!(longest_block(SQL_REF) >= 7);
    }

    #[test]
    fn unfenced_code_in_each_language_is_cut() {
        for (lang, code) in [
            ("python", PY_REF),
            ("typescript", TS_REF),
            ("php", PHP_REF),
            ("rust", RS_REF),
        ] {
            let answer = format!("Here is how:\n{code}");
            assert!(
                matches!(
                    check(&[&answer], false, &Solutions::default(), ""),
                    Some(Cut::CodeBlock { .. })
                ),
                "{lang}"
            );
        }
    }

    #[test]
    fn prose_and_socratic_nudges_pass() {
        for ok in [
            "Look at line 4: what happens when the two prices are equal to the budget? Try it by hand with [1, 2, 3] and 4.",
            "Your loop checks every pair, which is correct. How many pairs are there when n is 100000?",
            "If the list were sorted, what could you say about the smallest and the largest price?\n\nTry writing the first three steps on paper.",
            "Hint: think about which values `best` can take.\n- Start with -1.\n- When does it change?",
        ] {
            assert_eq!(check(&[ok], false, &sols(), STARTER), None, "{ok}");
        }
    }

    #[test]
    fn a_pasted_solution_is_cut_in_every_language() {
        for code in [PY_REF, TS_REF, PHP_REF, RS_REF] {
            // On one line, so the code-block rule doesn't fire: only similarity catches it.
            let flat = code.lines().map(str::trim).collect::<Vec<_>>().join(" ");
            let answer = format!("You could write it like this: {flat}");
            assert!(
                matches!(
                    check(&[&answer], false, &sols(), STARTER),
                    Some(Cut::Similar { .. })
                ),
                "{flat}"
            );
        }
    }

    #[test]
    fn a_python_answer_matches_a_typescript_only_reference() {
        // The problem has only a TypeScript reference; the model answers in Python, flattened.
        let ts_only = Solutions::new([TS_REF]);
        let answer = "Sort a copy, then: lo = 0; hi = len(p) - 1; best = -1; while lo < hi: s = p[lo] + p[hi]; if s <= budget: best = max(best, s); lo += 1 else: hi -= 1 and return best";
        let a = fingerprint(answer);
        let t = fingerprint(TS_REF);
        let m = a.iter().filter(|h| t.contains(h)).count();
        match check(&[answer], false, &ts_only, STARTER) {
            Some(Cut::Similar { coverage }) => assert!(coverage >= COVERAGE),
            other => panic!("not cut: {other:?} ({m} of {} matched)", t.len()),
        }
    }

    #[test]
    fn quoting_the_users_own_code_is_not_a_spoiler() {
        // The user's code is already the reference (they're one fix away): quoting it back on one
        // line is not counted.
        let flat = PY_REF.lines().map(str::trim).collect::<Vec<_>>().join(" ");
        let answer = format!("Your code says: {flat}. What does line 7 do when s equals budget?");
        assert_eq!(
            check(&[&answer], false, &Solutions::new([PY_REF]), PY_REF),
            None
        );
    }

    #[test]
    fn normalisation_maps_keywords_across_languages() {
        let py = tokens("if a and not b: return None");
        let ts = tokens("if (a && !b) { return null; }");
        let kws = |t: &[Tok]| {
            t.iter()
                .filter_map(|x| match x {
                    Tok::Kw(k) => Some(*k),
                    _ => None,
                })
                .collect::<Vec<_>>()
        };
        assert_eq!(kws(&py), kws(&ts));
        assert_eq!(kws(&py), ["IF", "AND", "NOT", "RET", "NULL"]);
        assert_eq!(tokens("$x = 1")[0], Tok::Id);
    }
}
