//! The AI tutor's prompts in `content/tutor/` (ADR 0045): checked by `kb-pack validate`, silently
//! (a line appears only when something is wrong, so the output of a good catalogue is unchanged).
//! The app compiles the same files in; this check catches a bad edit before the build does.

use std::path::{Path, PathBuf};

/// `content/tutor`, next to `content/problems`.
pub fn tutor_dir_for(problems: &Path) -> PathBuf {
    problems
        .parent()
        .map(|p| p.join("tutor"))
        .unwrap_or_else(|| PathBuf::from("tutor"))
}

/// Every prompt the build expects, each with its header and placeholders; no stray files.
pub fn check_tutor(dir: &Path) -> Vec<String> {
    let mut errors = Vec::new();
    let expected = kb_tutor::prompts::expected();
    for (file, _, _) in expected {
        match std::fs::read_to_string(dir.join(file)) {
            Ok(text) => {
                if let Err(e) = kb_tutor::prompts::check(file, &text) {
                    errors.push(e);
                }
            }
            Err(e) => errors.push(format!("{file}: {e}")),
        }
    }
    if let Ok(entries) = std::fs::read_dir(dir) {
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            if !expected.iter().any(|x| x.0 == name) {
                errors.push(format!("{name}: not a prompt this build knows"));
            }
        }
    }
    errors
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_committed_prompts_pass_and_a_bad_edit_is_caught() {
        let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let dir = tutor_dir_for(&repo.join("content/problems"));
        assert_eq!(check_tutor(&dir), Vec::<String>::new());

        let tmp = std::env::temp_dir().join(format!("kb-pack-tutor-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        for (file, _, _) in kb_tutor::prompts::expected() {
            std::fs::copy(dir.join(file), tmp.join(file)).unwrap();
        }
        let nudge = std::fs::read_to_string(tmp.join("nudge.v1.md")).unwrap();
        std::fs::write(
            tmp.join("nudge.v1.md"),
            nudge.replace("{{reveal_policy}}", "anything goes"),
        )
        .unwrap();
        std::fs::write(tmp.join("extra.md"), "x").unwrap();
        let errors = check_tutor(&tmp);
        assert_eq!(errors.len(), 2, "{errors:?}");
        assert!(errors[0].contains("{{reveal_policy}}"));
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
