//! What the person has chosen, and where things are kept on this computer.
use crate::fail::Res;
use crate::files::write_json;
use crate::model::{MAX_SECONDS, MIN_SECONDS, aspects, captions, pacing};
use crate::shape::{Extra, Shape, Shape::*, one, part, text};
use crate::words::{DATA_NAME, NAME};
use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, RwLock};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FilmDefaults { pub style: String, pub aspect: String, pub seconds: f64, pub pacing: String, pub captions: String, pub language: String, pub music: String, pub sfx: bool, pub pictures: bool }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ExportDefaults { pub height: f64, pub fps: f64, pub quality: String, pub sound: bool, pub kit: bool, pub after: String }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub film: FilmDefaults, pub export: ExportDefaults, pub open_in: String, pub mode: String, pub theme: String, pub frame: String, pub motion: String, pub claude_path: String, pub model: String, pub projects_dir: String, pub export_dir: String,
    pub workers: f64, pub preview_quality: f64, pub review_pass: bool, pub voice_command: String, pub picture_command: String,
}
type Fields = Vec<(&'static str, Shape)>;
fn film() -> Fields {
    let mut styles = vec![String::new()];
    styles.extend(crate::looks::on_offer());
    vec![("style", One(styles)), ("aspect", aspects()), ("seconds", Num(MIN_SECONDS, MAX_SECONDS)), ("pacing", pacing()), ("captions", captions()), ("language", Text(1, 60)), ("music", one(&["auto", "off"])), ("sfx", Bool), ("pictures", Bool)]
}
fn export() -> Fields { vec![("height", Of(&[1080.0, 720.0])), ("fps", Of(&[0.0, 24.0, 25.0, 30.0, 50.0, 60.0])), ("quality", one(&["draft", "good", "best"])), ("sound", Bool), ("kit", Bool), ("after", one(&["nothing", "folder", "play"]))] }
fn plain() -> Fields { vec![("openIn", one(&["director", "studio"])), ("mode", one(&["point", "script", "cutting", "last"])), ("theme", one(&["system", "light", "dark"])), ("frame", one(&["own", "system"])), ("motion", one(&["system", "less"]))] }
fn tail() -> Fields { vec![("workers", Int(1.0, 8.0)), ("previewQuality", Num(0.25, 1.0)), ("reviewPass", Bool), ("voiceCommand", text(1000)), ("pictureCommand", text(1000))] }
fn model() -> Shape { one(&["default", "sonnet", "opus", "haiku"]) }

/// What the window may change directly. Folders and programs are only ever picked in the system's own window.
pub fn patch_shape() -> Shape {
    let mut f = vec![("film", Obj(part(film()), Extra::Refuse)), ("export", Obj(part(export()), Extra::Refuse))];
    f.extend(plain());
    f.extend(vec![("claudePath", Is(json!(""))), ("model", model())]);
    f.extend(tail());
    Obj(part(f), Extra::Refuse)
}
fn home() -> PathBuf { dirs::home_dir().unwrap_or_else(|| PathBuf::from(".")) }
/// Settings and saved films stay where they have always been, whatever the product is called.
pub fn user_dir(p: &str) -> PathBuf {
    let base = std::env::var_os("REEL_USER_DATA").map(PathBuf::from).unwrap_or_else(|| dirs::config_dir().unwrap_or_else(home).join(DATA_NAME));
    if p.is_empty() { base } else { base.join(p) }
}
/// Fonts, looks, sounds and Claude's guides: next to the installed program, or in this repository while developing.
pub fn resources(p: &str) -> PathBuf {
    static BASE: LazyLock<PathBuf> = LazyLock::new(|| {
        if let Some(r) = std::env::var_os("REEL_RESOURCES") { return r.into() }
        // While developing, the files in the project count, not the copies that a build made of them.
        #[cfg(debug_assertions)]
        { let live = Path::new(env!("CARGO_MANIFEST_DIR")).join("../resources"); if live.is_dir() { return live } }
        let exe = std::env::current_exe().and_then(std::fs::canonicalize).unwrap_or_default();
        let dir = exe.parent().unwrap_or(Path::new("."));
        let near = [dir.join("studio"), dir.join("../lib").join(NAME).join("studio"), dir.join("../Resources/studio")];
        near.iter().find(|d| d.is_dir()).unwrap_or(&near[0]).clone()
    });
    BASE.join(p)
}
/// How many parts of an export the computer draws with ease at the same time: about one for every three threads.
fn side_by_side() -> f64 { std::thread::available_parallelism().map_or(3, |n| ((n.get() + 1) / 3).clamp(2, 4)) as f64 }
pub fn usual() -> Settings {
    let root = std::env::var_os("REEL_HOME").map(PathBuf::from).unwrap_or_else(|| dirs::video_dir().unwrap_or_else(|| home().join("Videos")).join(DATA_NAME));
    let dir = |n: &str| root.join(n).to_string_lossy().into_owned();
    Settings {
        film: FilmDefaults { style: String::new(), aspect: "9:16".into(), seconds: 30.0, pacing: "balanced".into(), captions: "auto".into(), language: "English".into(), music: "auto".into(), sfx: true, pictures: false },
        export: ExportDefaults { height: 1080.0, fps: 0.0, quality: "good".into(), sound: true, kit: true, after: "nothing".into() },
        open_in: "director".into(), mode: "point".into(), theme: "system".into(), frame: "own".into(), motion: "system".into(), claude_path: String::new(), model: "default".into(), projects_dir: dir("Projects"), export_dir: dir("Exports"), workers: side_by_side(), preview_quality: 0.6, review_pass: true, voice_command: String::new(), picture_command: String::new(),
    }
}
static NOW: RwLock<Option<Settings>> = RwLock::new(None);
/// One damaged value must not take the others with it, least of all the folder the films are in.
fn keep(base: &mut Map<String, Value>, shape: &Fields, from: &Value) {
    for (k, s) in shape { if let Some(Ok(v)) = from.get(*k).map(|v| s.check(Some(v))) { base.insert(k.to_string(), v); } }
}
pub fn settings() -> Settings {
    if let Some(s) = NOW.read().unwrap_or_else(|e| e.into_inner()).as_ref() { return s.clone() }
    let mut saved: Value = std::fs::read_to_string(user_dir("settings.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    // The Studio had another name before.
    if saved["openIn"] == "editor" { saved["openIn"] = "studio".into() }
    let mut v = json!(usual());
    if let Some(m) = v.as_object_mut() {
        let mut all = plain();
        all.extend(vec![("claudePath", text(500)), ("model", model()), ("projectsDir", Text(1, 500)), ("exportDir", Text(1, 500))]);
        all.extend(tail());
        keep(m, &all, &saved);
        for (k, f) in [("film", film()), ("export", export())] { if let Some(m) = m.get_mut(k).and_then(Value::as_object_mut) { keep(m, &f, &saved[k]) } }
    }
    let s: Settings = serde_json::from_value(v).unwrap_or_else(|_| usual());
    *NOW.write().unwrap_or_else(|e| e.into_inner()) = Some(s.clone());
    s
}
/// Which of the four colour worlds the window opens in: one of the ways of directing, `last` for the one used last, or the Studio.
pub fn opens_in(s: &Settings) -> &str { if s.open_in == "studio" { "studio" } else { &s.mode } }
/// The colour behind everything before the page is there, so that opening the app never flashes. These are the values of `--ground` in the window's tokens.css, and a test holds the two together.
pub fn ground(mode: &str, dark: bool) -> (u8, u8, u8) {
    match (mode, dark) {
        ("script", false) => (0xc9, 0xd2, 0xd5), ("script", true) => (0x11, 0x19, 0x1b),
        ("cutting", false) => (0xd3, 0xdb, 0xdb), ("cutting", true) => (0x1d, 0x25, 0x27),
        ("studio", true) => (0x1b, 0x1c, 0x1f), (_, true) => (0x16, 0x1a, 0x23), _ => (0xe8, 0xea, 0xe7),
    }
}
/// Takes a change that has already been checked, and keeps everything else.
pub fn save(patch: &Map<String, Value>) -> Res<Settings> {
    let mut v = json!(settings());
    for (k, x) in patch {
        match (v[k.as_str()].as_object_mut(), x.as_object()) {
            (Some(old), Some(new)) => old.extend(new.clone()),
            _ => v[k.as_str()] = x.clone(),
        }
    }
    let s: Settings = serde_json::from_value(v)?;
    write_json(&user_dir("settings.json"), &s)?;
    *NOW.write().unwrap_or_else(|e| e.into_inner()) = Some(s.clone());
    Ok(s)
}
pub fn save_one(k: &str, v: impl Into<Value>) -> Res<Settings> { let mut m = Map::new(); m.insert(k.into(), v.into()); save(&m) }
/// Everything back to usual, except folders, the Claude program, and the programs for the voice and for pictures.
pub fn reset() -> Res<Settings> {
    let mut m = json!(usual()).as_object().cloned().unwrap_or_default();
    for k in ["projectsDir", "exportDir", "claudePath", "voiceCommand", "pictureCommand"] { m.remove(k); }
    save(&m)
}

#[cfg(test)]
mod tests {
    use super::*;
    /// The engine paints the window before the page is there. Both have to know the same eight grounds.
    #[test]
    fn the_first_moment_has_the_colours_of_the_window() {
        let css = std::fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/renderer/src/styles/tokens.css")).unwrap();
        let after = |text: &str, name: &str| text.split_once(&format!("{name}: ")).map(|(_, t)| t.split(';').next().unwrap_or("").to_string());
        for mode in ["point", "script", "cutting", "studio"] {
            for dark in [false, true] {
                let tone = if dark { "[data-tone='dark']" } else { "[data-tone='light']" };
                let named = css.split('}').filter_map(|b| b.split_once('{')).filter(|(who, _)| who.contains(tone) && who.contains(&format!("[data-mode='{mode}']"))).find_map(|(_, what)| after(what, "--ground")).unwrap_or_else(|| panic!("{mode} {tone} has no ground"));
                let hex = after(&css, named.trim_start_matches("var(").trim_end_matches(')')).unwrap();
                let (r, g, b) = ground(mode, dark);
                assert_eq!(hex, format!("#{r:02x}{g:02x}{b:02x}"), "{mode} {tone}");
            }
        }
        assert_eq!(ground("last", true), ground("point", true));
    }
}
