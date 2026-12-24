//! Reads a scene before it is ever run. Scenes are code that Claude wrote, so anything that reaches out is refused.
use crate::js::{head, len};
use regex::Regex;
use std::sync::LazyLock;

static BANNED: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| {
    [
        (r"(?i)https?://", "uses an outside web address"),
        (r"\b(fetch|importScripts|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\s*\(|\bnew\s+(XMLHttpRequest|WebSocket|EventSource|Worker)\b", "tries to use the network"),
        (r"(?m)\b(eval|Function)\s*\(|\bimport\s*\(|^\s*import\s", "runs or imports outside code"),
        (r"\bDate\.now\b|\bnew\s+Date\b|\bperformance\.now\b|\bMath\.random\b", "uses the clock or true randomness, so frames would not repeat"),
        (r"\b(setTimeout|setInterval|requestAnimationFrame)\s*\(", "uses timers instead of the timeline"),
        (r"\b(localStorage|sessionStorage|indexedDB|document\.cookie|postMessage|window\.parent|window\.top)\b", "reaches outside the scene"),
        (r"(?i)<(iframe|object|embed|link|meta|base|form)\b|<script[^>]+\bsrc\s*=", "contains a tag that is not allowed"),
        (r"(?i)@import\b", "imports outside styles"),
        (r"(?i)\bpictures/[\w-]+\.(png|svg|jpe?g|webp)", "links to a reference picture, which is only there to look at"),
    ].into_iter().map(|(r, w)| (Regex::new(r).unwrap(), w)).collect()
});
static FRAME: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"class\s*=\s*["'][^"']*\bframe\b"#).unwrap());
static CALL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"\bRM\.scene\(\s*['"`]([^'"`]+)"#).unwrap());

/// What a newly drawn scene must not do. Scenes of older films may.
pub fn borrowed(html: &str) -> Vec<String> {
    static BOX: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"(?i)class\s*=\s*["'][^"']*\bstamp\b"#).unwrap());
    if BOX.is_match(html) { vec!["The scene puts a box with a date over the picture. Tell the time and the place with things in the scene".into()] } else { vec![] }
}
/// What is wrong with a script for music or sounds, before it is run.
pub fn script_problems(js: &str, part: &str) -> Vec<String> {
    let mut out = vec![];
    if len(js) > 200_000 { out.push(format!("{part}.js is too large")) }
    if js.to_lowercase().contains("</script") { out.push(format!("{part}.js holds a script tag. Write plain JavaScript")) }
    if js.matches(&format!("RM.{part}(")).count() != 1 { out.push(format!("{part}.js has to call RM.{part}(…) exactly once")) }
    for (re, why) in BANNED.iter() { if let Some(m) = re.find(js) { out.push(format!("{part}.js {why} ({})", head(m.as_str().trim(), 40))) } }
    out
}
pub fn problems(scene: &str, html: &str) -> Vec<String> {
    let mut out = vec![];
    if len(html) > 700_000 { out.push("The scene file is too large".into()) }
    if !FRAME.is_match(html) { out.push("There is no <div class=\"frame\">".into()) }
    let calls: Vec<String> = CALL.captures_iter(html).map(|c| c[1].to_string()).collect();
    if calls.len() != 1 { out.push(format!("RM.scene must be called once, and it is called {} times", calls.len())) }
    else if calls[0] != scene { out.push(format!("RM.scene is called with \"{}\" instead of \"{scene}\"", calls[0])) }
    for (i, (re, why)) in BANNED.iter().enumerate() {
        // The one address that only names the drawing format is fine.
        let hit = re.find_iter(html).find(|m| i != 0 || !html[m.end()..].get(..11).is_some_and(|s| s.eq_ignore_ascii_case("www.w3.org/")));
        if let Some(m) = hit { out.push(format!("The scene {why} ({})", head(m.as_str().trim(), 40))) }
    }
    out
}
