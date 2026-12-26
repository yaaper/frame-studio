//! Sounds, pictures, the voice and the library.
use crate::fail::{Res, no};
use crate::files::{base_name, ext, hash, inside, now, read_json, remove, text, uid, write, write_json};
use crate::film::origin;
use crate::js::{head, json as js_json};
use crate::model::Audio;
use crate::run::{command, ffmpeg, finish, run, sound_length};
use crate::settings::{resources, settings, user_dir};
use crate::speech::{self, Heard};
use crate::store::at;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};
use unicode_normalization::UnicodeNormalization;

pub const AUDIO_EXT: &[&str] = &["mp3", "wav", "m4a", "aac", "ogg", "flac"];
pub const IMAGE_EXT: &[&str] = &["png", "jpg", "jpeg", "webp"];
pub const NOTE_EXT: &[&str] = &["txt", "md"];
#[derive(Clone, Debug, Serialize)]
pub struct Sound { pub id: String, pub kind: String, pub name: String, pub note: String, pub file: String, pub duration: f64, pub source: String }
/// The recordings that come with the app, one by one, for placing by hand.
pub fn sounds() -> &'static [Sound] {
    static ALL: LazyLock<Vec<Sound>> = LazyLock::new(|| crate::sound::TAKES.as_array().into_iter().flatten().flat_map(|f| {
        let about = f["about"].as_str().unwrap_or("").to_string();
        f["takes"].as_array().cloned().unwrap_or_default().into_iter().filter_map(move |t| {
            let id = t["id"].as_str()?.to_string();
            let mut name = id.replace("bed-", "").replace('-', " ");
            name[..1].make_ascii_uppercase();
            Some(Sound { file: format!("{id}.mp3"), kind: "sfx".into(), name, note: about.clone(), duration: t["seconds"].as_f64()?, source: "A real recording, free to use".into(), id })
        })
    }).collect());
    &ALL
}

fn safe_name(s: &str) -> String {
    let t: String = s.nfkd().filter(|c| c.is_ascii_alphanumeric() || "_-. ".contains(*c)).collect();
    let t = head(t.trim(), 60);
    if t.is_empty() { "file".into() } else { t }
}
pub fn title(file: &Path) -> String {
    let stem = file.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    let mut out = String::new();
    for c in stem.chars() { if c == '_' || c == '-' { if !out.ends_with(' ') { out.push(' ') } } else { out.push(c) } }
    let t = head(out.trim(), 80);
    if t.is_empty() { "Untitled".into() } else { t }
}
/// Spaces and letters outside plain English, made safe for an address.
pub fn address(p: &str) -> String { p.bytes().map(|b| if b.is_ascii_alphanumeric() || b";,/?:@&=+$-_.!~*'()#".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") }).collect() }
fn bring(from: &Path, to: &Path) -> Res { if let Some(d) = to.parent() { fs::create_dir_all(d)? } fs::copy(from, to)?; Ok(()) }

#[derive(Clone, Debug)]
pub struct Taken { pub file: String, pub duration: f64, pub kind: String, pub name: String }
/// Copies a bundled or saved sound into the film, so the film never depends on the library.
pub fn take_sound(id: &str, item: &str) -> Res<Taken> {
    let (from, file, t) = if let Some(s) = sounds().iter().find(|x| x.id == item) { (resources("takes").join(&s.file), s.file.clone(), (s.duration, &s.kind, &s.name)) }
        else if let Some(s) = saved().iter().find(|x| x.id == item) { return { let rel = format!("audio/library/{}", base_name(&s.file)); if !at(id, &rel).exists() { bring(&user_dir("library").join(&s.file), &at(id, &rel))? } Ok(Taken { file: rel, duration: s.duration, kind: s.kind.clone(), name: s.name.clone() }) } }
        else { return no("That sound is not in the library") };
    let rel = format!("audio/library/{file}");
    if !at(id, &rel).exists() { bring(&from, &at(id, &rel))? }
    Ok(Taken { file: rel, duration: t.0, kind: t.1.clone(), name: t.2.clone() })
}
fn called(src: &Path) -> String { src.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default() }
/// Brings an outside file in. Anything the encoder cannot read as sound is refused.
pub fn import_audio(id: &str, src: &Path, kind: &str) -> Res<Taken> {
    let duration = sound_length(src);
    if duration == 0.0 { return no(format!("“{}” has no sound the studio can read", called(src))) }
    let e = ext(&text(src));
    let keep = AUDIO_EXT.contains(&e.as_str());
    let rel = format!("audio/{kind}/{}-{}.{}", uid(3), safe_name(&title(src)), if keep { &e } else { "m4a" });
    if keep { bring(src, &at(id, &rel))? } else {
        fs::create_dir_all(at(id, &format!("audio/{kind}")))?;
        let r = run(ffmpeg(), &["-v", "error", "-y", "-i", &text(src), "-vn", "-c:a", "aac", "-b:a", "192k", &text(&at(id, &rel))]);
        if r.code != 0 { return no(format!("“{}” could not be read", called(src))) }
    }
    Ok(Taken { file: rel, duration, kind: kind.into(), name: title(src) })
}
/// A name ending in .png proves nothing. The picture has to open.
pub fn opens(src: &Path) -> Res {
    let mut c = command(ffmpeg());
    c.args(["-v", "error", "-i", &text(src), "-frames:v", "1", "-f", "null", "-"]);
    if finish(c, "", 20).code != 0 { return no(format!("“{}” is not a picture the studio can open", called(src))) }
    Ok(())
}
pub fn import_image(id: &str, src: &Path) -> Res<(String, String)> {
    let e = ext(&text(src));
    if !IMAGE_EXT.contains(&e.as_str()) { return no("Use a PNG, JPEG or WebP picture") }
    opens(src)?;
    let rel = format!("assets/graphics/{}-{}.{e}", uid(3), safe_name(&title(src)));
    bring(src, &at(id, &rel))?;
    Ok((rel, title(src)))
}
pub fn clip(kind: &str, name: &str, file: &str, source: f64) -> Audio {
    Audio { id: uid(5), kind: kind.into(), name: name.into(), file: file.into(), scene_id: None, start: 0.0, offset: 0.0, duration: source, source, volume: 1.0, fade_in: 0.0, fade_out: 0.0, muted: false, raw: None, speed: 1.0, level: false, clean: false, dip: 0.0, speech: vec![], said: vec![], loud: String::new() }
}
/// A voice that has been listened to: it knows where it speaks and, when the words are known, when each of them begins.
pub fn voice(id: &str, name: &str, file: &str, source: f64, words: &str) -> (Audio, Heard) {
    let h = speech::hear(&at(id, file), words);
    (Audio { speech: h.speech.clone(), said: h.said.clone(), loud: h.loud.clone(), ..clip("narration", name, file, source) }, h)
}
/// Speed, levelling and noise reduction are worked into a new file, so what is heard here is exactly what is exported. The recording itself is never touched.
pub fn treat(id: &str, a: &Audio, patch: &Value) -> Res<Audio> {
    let speed = patch["speed"].as_f64().unwrap_or(a.speed);
    let level = patch["level"].as_bool().unwrap_or(a.level);
    let clean = patch["clean"].as_bool().unwrap_or(a.clean);
    let raw = a.raw.clone().unwrap_or_else(|| a.file.clone());
    let Some(from) = inside(&at(id, ""), &raw).filter(|f| f.exists()) else { return no("The original recording is missing from the project") };
    let plain = speed == 1.0 && !level && !clean;
    let mut file = raw.clone();
    if !plain {
        file = format!("audio/treated/{}.flac", &hash(format!("{raw}{}", js_json(&json!({"speed": speed, "level": level, "clean": clean}))))[..14]);
        let to = at(id, &file);
        if !to.exists() {
            fs::create_dir_all(at(id, "audio/treated"))?;
            let mut steps: Vec<String> = vec![];
            if clean { steps.extend(["highpass=f=70".into(), "afftdn=nr=14:nf=-42:tn=1".into()]) }
            if level { steps.push("loudnorm=I=-16:TP=-1.5:LRA=11".into()) }
            if speed != 1.0 { steps.push(format!("atempo={}", crate::js::num(speed))) }
            let part = PathBuf::from(format!("{}.part", text(&to)));
            let mut c = command(ffmpeg());
            c.args(["-v", "error", "-y", "-i", &text(&from), "-vn", "-af", &format!("{},aresample=48000", steps.join(",")), "-sample_fmt", "s16", "-f", "flac", &text(&part)]);
            let r = finish(c, "", 180);
            if r.code != 0 { remove(&part); return no(format!("The sound could not be changed. {}", head(&r.err, 160))) }
            fs::rename(part, &to)?;
        }
    }
    let source = sound_length(&at(id, &file));
    if source == 0.0 { return no("The sound could not be changed") }
    let k = a.speed / speed;
    let (mut heard, mut said) = (a.speech.clone(), a.said.clone());
    for s in &mut heard { s.from *= k; s.to *= k }
    for w in &mut said { w.at *= k }
    let loud = if a.loud.is_empty() { String::new() } else { speech::hear(&at(id, &file), "").loud };
    let offset = (a.offset * k).min((source - 0.05).max(0.0));
    Ok(Audio { speed, level, clean, file, raw: (!plain).then_some(raw), source, offset, duration: (a.duration * k).min(source - offset).max(0.05), speech: heard, said, loud, ..a.clone() })
}
/// Something to show Claude next to a request: a picture, or a page of notes.
pub fn attach(id: &str, src: &Path) -> Res<Value> {
    let e = ext(&text(src));
    let note = NOTE_EXT.contains(&e.as_str());
    if !note && !IMAGE_EXT.contains(&e.as_str()) { return no("Attach a picture, or a .txt or .md file") }
    if fs::metadata(src)?.len() > if note { 200_000 } else { 30_000_000 } { return no(format!("“{}” is too large to attach", called(src))) }
    if !note { opens(src)? }
    let file = format!("assets/notes/{}-{}.{e}", uid(3), safe_name(&title(src)));
    bring(src, &at(id, &file))?;
    let url = (!note).then(|| format!("{}/{}", origin(&format!("p-{id}")), address(&file)));
    Ok(json!({"file": file, "name": head(&called(src), 80), "url": url}))
}
/// A sound as plain numbers, one channel, 8000 a second.
pub fn samples(file: &Path) -> Res<Vec<i16>> {
    let r = run(ffmpeg(), &["-v", "error", "-i", &text(file), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"]);
    if r.code != 0 { return no(format!("“{}” could not be read", called(file))) }
    Ok(r.out.chunks_exact(2).map(|b| i16::from_le_bytes([b[0], b[1]])).collect())
}
/// The shape of a sound measured from the file itself, at 100 points a second.
pub fn peaks(file: &Path, cache_dir: &Path) -> Res<Value> {
    let st = fs::metadata(file)?;
    let when = st.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis());
    let cache = cache_dir.join(format!("peaks-{}.json", &hash(format!("{}{}{when}", called(file), st.len()))[..16]));
    if let Ok(v) = read_json(&cache) { return Ok(v) }
    let points: Vec<f64> = samples(file)?.chunks(80).map(|c| crate::js::round(f64::from(c.iter().map(|x| i32::from(*x).abs()).max().unwrap_or(0)) / 32768.0 * 1000.0) / 1000.0).collect();
    let v = json!({"peaks": points, "perSecond": 100});
    write(&cache, js_json(&v))?;
    Ok(v)
}
/// Splits a command the way a person writes one, without ever giving it to a shell.
pub fn split_command(cmd: &str) -> Vec<String> {
    static PART: LazyLock<regex::Regex> = LazyLock::new(|| regex::Regex::new(r#""([^"]*)"|'([^']*)'|\S+"#).unwrap());
    PART.captures_iter(cmd).map(|c| c.get(1).or(c.get(2)).or(c.get(0)).map_or("", |m| m.as_str()).to_string()).collect()
}
/// Optional voice: any program on this computer that reads text and writes a WAV to {out}.
pub fn speak(id: &str, words: &str) -> Res<(String, f64)> {
    let cmd = settings().voice_command;
    if cmd.trim().is_empty() { return no("No voice is set up. Add one in Settings, or import a recording.") }
    let parts = split_command(&cmd);
    if !parts.iter().any(|x| x.contains("{out}")) { return no("The voice command needs {out} where the WAV file goes") }
    let rel = format!("audio/narration/voice-{}.wav", uid(4));
    fs::create_dir_all(at(id, "audio/narration"))?;
    let out = at(id, &rel);
    let all: Vec<String> = parts.iter().map(|x| x.replace("{out}", &text(&out)).replace("{text}", words)).collect();
    let mut c = command(&all[0]);
    c.args(&all[1..]);
    let r = finish(c, words, 180);
    let d = if out.exists() { sound_length(&out) } else { 0.0 };
    if d == 0.0 { return no(format!("The voice program did not produce any sound. {}", head(&r.err, 160))) }
    Ok((rel, d))
}

// ---- library --------------------------------------------------------------------------
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Saved { pub id: String, pub kind: String, pub name: String, pub file: String, pub duration: f64, #[serde(default, skip_serializing_if = "Option::is_none")] pub style: Option<String>, #[serde(default)] pub at: f64 }
static SHELF: Mutex<()> = Mutex::new(());
fn index() -> PathBuf { user_dir("library/index.json") }
pub fn saved() -> Vec<Saved> { fs::read_to_string(index()).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default() }
fn add(s: Saved) -> Res { let _one = SHELF.lock(); let mut l = vec![s]; l.extend(saved()); write_json(&index(), &l) }
pub fn library() -> Vec<Value> {
    let base = origin("media");
    let own = saved().into_iter().map(|s| json!({"id": s.id, "kind": s.kind, "name": s.name, "note": "", "url": if s.kind == "scene" { format!("{base}/library/{}/frame.jpg", s.file) } else { format!("{base}/library/{}", address(&s.file)) }, "duration": s.duration, "builtIn": false, "source": "Added by you", "style": s.style}));
    let ours = sounds().iter().map(|s| json!({"id": s.id, "kind": s.kind, "name": s.name, "note": s.note, "url": format!("{base}/takes/{}", s.file), "duration": s.duration, "builtIn": true, "source": s.source}));
    own.chain(ours).collect()
}
pub fn add_to_library(kind: &str, src: &Path) -> Res {
    let e = ext(&text(src));
    let picture = kind == "image";
    let duration = if picture { 0.0 } else { sound_length(src) };
    if !(if picture { IMAGE_EXT } else { AUDIO_EXT }).contains(&e.as_str()) || (!picture && duration == 0.0) { return no(format!("“{}” is not a file the studio can use", called(src))) }
    if picture { opens(src)? }
    let id = uid(5);
    let file = format!("{kind}/{id}.{e}");
    bring(src, &user_dir("library").join(&file))?;
    add(Saved { id, kind: kind.into(), name: title(src), file, duration, style: None, at: now() })
}
pub fn remove_from_library(id: &str) -> Res {
    let _one = SHELF.lock();
    let l = saved();
    let Some(s) = l.iter().find(|x| x.id == id) else { return Ok(()) };
    if let Some(f) = inside(&user_dir("library"), &s.file) { remove(&f) }
    write_json(&index(), &l.iter().filter(|x| x.id != id).collect::<Vec<_>>())
}
pub fn save_scene(name: &str, duration: f64, style: &str, html: &str, meta: &Value, cast: &Value, frame: Option<PathBuf>) -> Res {
    let id = uid(5);
    let dir = user_dir(&format!("library/scene/{id}"));
    write(&dir.join("scene.html"), html)?;
    write_json(&dir.join("scene.json"), meta)?;
    write_json(&dir.join("cast.json"), cast)?;
    if let Some(f) = frame { fs::copy(f, dir.join("frame.jpg"))?; }
    add(Saved { file: format!("scene/{id}"), id, kind: "scene".into(), name: name.into(), duration, style: Some(style.into()), at: now() })
}
pub struct SavedScene { pub name: String, pub html: String, pub meta: Value, pub cast: Value }
pub fn saved_scene(id: &str) -> Res<SavedScene> {
    let Some(s) = saved().into_iter().find(|x| x.id == id && x.kind == "scene") else { return no("That scene is not in the library") };
    let dir = user_dir("library").join(&s.file);
    Ok(SavedScene { name: s.name, html: fs::read_to_string(dir.join("scene.html"))?, meta: read_json(&dir.join("scene.json"))?, cast: read_json(&dir.join("cast.json"))? })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reads_a_command_without_a_shell() {
        assert_eq!(split_command(r#"say --out "{out}" 'two words' $HOME;rm"#), ["say", "--out", "{out}", "two words", "$HOME;rm"]);
        assert_eq!(title(Path::new("/a/my_nice--song.mp3")), "my nice song");
        assert_eq!(address("a b/ü.png"), "a%20b/%C3%BC.png");
        assert_eq!(safe_name("Ünï/co:de"), "Unicode");
    }
}
