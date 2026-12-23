use crate::js;
use regex::Regex;
use std::sync::LazyLock;

/// The one place the product is named. Folders and settings keep their own fixed name, so renaming never loses a film.
pub const NAME: &str = "Frame Studio";
pub const DATA_NAME: &str = "Reel Maker";

/// Claude's closing words, without any markup.
pub fn plain(s: &str) -> String {
    static STEPS: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| {
        [(r"(?s)```.*?```", ""), (r"(?m)^#+\s*", ""), (r"(\*\*|__|`)", ""), (r"(?m)^\s*[-*]\s+", ""), (r"\s*\n+\s*", " ")].into_iter().map(|(r, w)| (Regex::new(r).unwrap(), w)).collect()
    });
    let mut t = s.to_string();
    for (re, with) in STEPS.iter() { t = re.replace_all(&t, *with).into_owned() }
    js::head(t.trim(), 700)
}
