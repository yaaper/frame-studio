//! Answers what pages ask for. Only a few folders can be reached, and links to other places are refused.
use crate::files::{ext, inside, text};
use crate::film::scene_policy;
use crate::model::is_project_id;
use crate::settings::{resources, user_dir};
use crate::store;
use std::fs;
use std::io::{Read, Seek, SeekFrom};
use std::path::PathBuf;

pub struct Answer { pub status: u16, pub headers: Vec<(&'static str, String)>, pub body: Vec<u8> }
fn empty(status: u16) -> Answer { Answer { status, headers: vec![("access-control-allow-origin", "*".into())], body: vec![] } }

fn kind(file: &str) -> &'static str {
    match ext(file).as_str() {
        "html" => "text/html; charset=utf-8", "js" => "text/javascript; charset=utf-8", "css" => "text/css; charset=utf-8", "json" => "application/json", "svg" => "image/svg+xml", "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "webp" => "image/webp",
        "woff2" => "font/woff2", "ttf" => "font/ttf", "mp3" => "audio/mpeg", "wav" => "audio/wav", "m4a" => "audio/mp4", "ogg" => "audio/ogg", "flac" => "audio/flac", "mp4" => "video/mp4", _ => "application/octet-stream",
    }
}
/// Only these parts of a film can be reached from a page. Project data, history and logs cannot.
fn open_part(rel: &str) -> bool { matches!(rel, "film.html" | "film-export.html" | "film-check.html" | "film-score.html") || ["audio/", "assets/", "previews/", "raw/pictures/"].iter().any(|p| rel.starts_with(p)) }
fn locate(host: &str, rel: &str) -> Option<PathBuf> {
    if let Some(id) = host.strip_prefix("p-") {
        if !is_project_id(id) || !open_part(rel) { return None }
        // Engine and fonts always come from the app, never from a copy a scene could have changed.
        if let Some(r) = rel.strip_prefix("assets/lib/") { return inside(&resources("lib"), r) }
        if let Some(r) = rel.strip_prefix("assets/takes/") { return inside(&resources("takes"), r) }
        if let Some(r) = rel.strip_prefix("assets/fonts/") { return inside(&resources("fonts"), r) }
        return inside(&store::dir(id), rel);
    }
    if host != "media" { return None }
    let (part, r) = rel.split_once('/')?;
    match part { "styles" | "takes" | "fonts" => inside(&resources(part), r), "library" => inside(&user_dir("library"), r), _ => None }
}
fn decode(p: &str) -> Option<String> {
    let b = p.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' { out.push(u8::from_str_radix(p.get(i + 1..i + 3)?, 16).ok()?); i += 3 } else { out.push(b[i]); i += 1 }
    }
    String::from_utf8(out).ok()
}
/// `reel://p-<film>/film.html`, `reel://media/sounds/pop.mp3`
pub fn answer(method: &str, url: &str, range: Option<&str>) -> Answer {
    let Some(rest) = url.strip_prefix("reel://").or_else(|| url.strip_prefix("http://reel.")) else { return empty(404) };
    let rest = rest.split(['?', '#']).next().unwrap_or("");
    let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
    let Some(rel) = decode(path) else { return empty(400) };
    let Some(file) = (method == "GET").then(|| locate(host, rel.trim_start_matches('/'))).flatten() else { return empty(404) };
    let Ok(st) = fs::metadata(&file) else { return empty(404) };
    if !st.is_file() { return empty(404) }
    let size = st.len();
    let mut headers = vec![
        ("content-type", kind(&text(&file)).to_string()), ("accept-ranges", "bytes".into()), ("access-control-allow-origin", "*".into()), ("x-content-type-options", "nosniff".into()), ("cache-control", "no-cache".into()),
    ];
    if let Some(id) = host.strip_prefix("p-") { headers.push(("content-security-policy", scene_policy(id))) }
    let part = range.and_then(|r| r.strip_prefix("bytes=")).and_then(|r| r.split_once('-')).filter(|(a, b)| !a.is_empty() || !b.is_empty());
    let (mut from, mut to) = (0, size.saturating_sub(1));
    if let Some((a, b)) = part {
        match (a.parse::<u64>(), b.parse::<u64>()) {
            (Ok(a), Ok(b)) => { from = a; to = to.min(b) }
            (Ok(a), Err(_)) => from = a,
            (Err(_), Ok(b)) => from = size.saturating_sub(b),
            _ => {}
        }
        if from > to || size == 0 { return Answer { status: 416, headers: vec![("content-range", format!("bytes */{size}"))], body: vec![] } }
        headers.push(("content-range", format!("bytes {from}-{to}/{size}")));
    }
    let want = if size == 0 { 0 } else { to - from + 1 };
    let mut body = Vec::with_capacity(want as usize);
    let read = fs::File::open(&file).and_then(|mut f| { f.seek(SeekFrom::Start(from))?; f.take(want).read_to_end(&mut body) });
    if read.is_err() { return empty(404) }
    headers.push(("content-length", body.len().to_string()));
    Answer { status: if part.is_some() { 206 } else { 200 }, headers, body }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn opens_only_what_a_page_needs() {
        assert_eq!(answer("GET", "reel://p-demo-one/assets/lib/engine.js?v=1", None).status, 200);
        assert_eq!(answer("GET", "reel://media/takes/takes.json", None).status, 200);
        for bad in ["reel://p-demo-one/project.json", "reel://p-demo-one/history/scenes/scene-001/r1.html", "reel://p-demo-one/assets/lib/..%2f..%2ftakes/takes.json", "reel://p-demo-one/audio/..%2f..%2fproject.json", "reel://media/plugin/x", "reel://other/x", "reel://p-../film.html", "file:///etc/passwd", "reel://p-demo-one/%zz"] {
            assert!(answer("GET", bad, None).status >= 400, "{bad}");
        }
        assert_eq!(answer("POST", "reel://media/takes/takes.json", None).status, 404);
        let a = answer("GET", "reel://p-demo-one/assets/lib/engine.js", Some("bytes=10-19"));
        assert_eq!((a.status, a.body.len()), (206, 10));
        assert_eq!(answer("GET", "reel://p-demo-one/assets/lib/engine.js", Some("bytes=-5")).body.len(), 5);
        assert_eq!(answer("GET", "reel://p-demo-one/assets/lib/engine.js", Some("bytes=99999999-")).status, 416);
    }
}
