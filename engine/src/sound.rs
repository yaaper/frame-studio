//! The sound of one film. Claude writes two scripts for it: `music.js`, notes for a small band, and `sounds.js`, every noise built
//! for its moment. They run in the same locked page that scenes run in. Because they ask for scenes, words and moments by name,
//! they can be played again when the cut changes, without asking Claude.
use crate::band::{self, Note, PLAYERS, Part};
use crate::checks::ask;
use crate::draw::Job;
use crate::fail::{Res, no};
use crate::files::{hash, log, now, remove, text, uid, write};
use crate::film::{moments, origin, scene_policy};
use crate::js::{json as js_json, num, trim};
use crate::lint;
use crate::media::clip;
use crate::mix::under_voice;
use crate::model::{Audio, Project};
use crate::settings::resources;
use crate::speech;
use crate::store::at;
use crate::timing::{anchor, total};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::fs;
use std::sync::LazyLock;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Kind { Music, Sounds }
impl Kind {
    pub fn file(self) -> &'static str { match self { Kind::Music => "music.js", Kind::Sounds => "sounds.js" } }
    fn part(self) -> &'static str { match self { Kind::Music => "music", Kind::Sounds => "sounds" } }
    fn mark(self) -> &'static str { match self { Kind::Music => "mu-", Kind::Sounds => "fx-" } }
}
/// Sounds that were made for this film, so they can be made again.
pub fn made(a: &Audio, k: Kind) -> bool { a.id.starts_with(k.mark()) }
const MOST: usize = 200;
/// Music without a voice, and the voice that the levels in `sounds.js` are meant for, on the scale of `Heard::level`.
const ALONE: f64 = -20.0;
const VOICE: f64 = -19.5;

/// The recordings, by what they are.
pub static TAKES: LazyLock<Value> = LazyLock::new(|| fs::read_to_string(resources("takes/takes.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(json!([])));
/// What a script can ask about the film. All times are seconds of the film.
fn film(p: &Project, k: Kind) -> Value {
    let mut start = 0.0;
    let scenes: Vec<Value> = p.scenes.iter().map(|s| { let from = start; start += s.duration; let m = moments(p, s); json!({"id": s.id, "name": s.name, "at": trim(from, 4), "D": s.duration, "said": m.said, "hits": m.hits}) }).collect();
    json!({"part": k.part(), "seconds": trim(total(p), 4), "scenes": scenes, "players": PLAYERS.iter().map(|x| x.0).collect::<Vec<_>>(), "takes": if k == Kind::Sounds { TAKES.clone() } else { json!([]) }})
}
fn page(p: &Project, k: Kind, script: &str) -> String {
    let data = js_json(&film(p, k)).replace('<', "\\u003c").replace(['\u{2028}', '\u{2029}'], " ");
    format!("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"{}\"><script>window.RM_FILM={data}</script><script src=\"assets/lib/score.js\"></script></head><body><script data-part>{script}\n//# sourceURL={}\n</script></body></html>", scene_policy(&p.id), k.file())
}
/// Everything a script depends on. The same again means that nothing has to be played again.
pub fn stamp(p: &Project, k: Kind, script: &str) -> String { hash(format!("2{script}{}", js_json(&film(p, k))))[..16].to_string() }
fn strings(v: &Value) -> Vec<String> { v.as_array().into_iter().flatten().filter_map(Value::as_str).map(String::from).collect() }

#[derive(Debug)]
pub struct Made { pub clips: Vec<Audio>, pub advice: Vec<String> }
/// Runs one script and makes its sound. What is wrong with it comes back in words Claude can act on.
pub fn perform(p: &Project, k: Kind, script: &str) -> Res<Result<Made, Vec<String>>> {
    let wrong = lint::script_problems(script, k.part());
    if !wrong.is_empty() { return Ok(Err(wrong)) }
    let began = now();
    write(&at(&p.id, "film-score.html"), page(p, k, script))?;
    let key = stamp(p, k, script);
    let dir = format!("audio/made/{}-{key}", k.part());
    let out = at(&p.id, &dir);
    remove(&out);
    let v = ask(&Job::Score { url: format!("{}/film-score.html?v={}", origin(&format!("p-{}", p.id)), num(now())), out: out.clone() })?;
    let errors = strings(&v["errors"]);
    if !errors.is_empty() { return Ok(Err(errors.into_iter().map(|e| format!("{}: {e}", k.file())).collect())) }
    let b = &v["built"];
    let clips = match k { Kind::Music => vec![music(p, b, &dir)?], Kind::Sounds => match sounds(p, b, &dir) { Ok(l) => l, Err(e) => return Ok(Err(vec![e])) } };
    log(format!("{} of {} made in {} s", k.part(), p.name, num(((now() - began) / 100.0).round() / 10.0)));
    Ok(Ok(Made { clips, advice: strings(&b["advice"]) }))
}
fn music(p: &Project, b: &Value, dir: &str) -> Res<Audio> {
    let mut parts: BTreeMap<String, Part> = b["players"].as_object().into_iter().flatten().map(|(k, v)| (k.clone(), Part { play: v["play"].as_str().unwrap_or("").into(), level: v["level"].as_f64().unwrap_or(0.0), pan: v["pan"].as_f64(), notes: vec![] })).collect();
    for n in b["notes"].as_array().into_iter().flatten() {
        let f = |i: usize| n[i].as_f64().unwrap_or(0.0);
        if let Some(x) = n[0].as_str().and_then(|w| parts.get_mut(w)) { x.notes.push(Note { at: f(1), len: f(2), key: (f(3) as i32).clamp(0, 127), vel: (f(4) as i32).clamp(1, 127) }) }
    }
    let end = total(p);
    let pcm = band::bytes(&band::perform(&parts, end, b["tape"].as_str().unwrap_or("warm"))?);
    let rel = format!("{dir}/music.wav");
    band::write_wav(&at(&p.id, &rel), &pcm)?;
    let title = b["title"].as_str().filter(|t| !t.is_empty()).unwrap_or("Music of this film");
    Ok(Audio { id: format!("{}{}", Kind::Music.mark(), uid(4)), ..clip("music", title, &rel, band::seconds(pcm.len())) })
}
fn sounds(p: &Project, b: &Value, dir: &str) -> Result<Vec<Audio>, String> {
    let l = b["sounds"].as_array().cloned().unwrap_or_default();
    if l.len() > MOST { return Err(format!("sounds.js: {} sounds are more than a film can hold. {MOST} is the limit", l.len())) }
    // The levels are written for a voice of ordinary loudness.
    let shift = level(p).map_or(0.0, |v| (v - VOICE).clamp(-9.0, 9.0));
    Ok(l.iter().enumerate().filter_map(|(i, s)| {
        let f = |k: &str| s[k].as_f64().unwrap_or(0.0);
        let bed = s["bed"] == true;
        let length = band::seconds(f("samples") as usize * 2);
        let (scene_id, start) = anchor(p, f("at"), !bed);
        let left = length - f("skip");
        if left < 0.03 { return None }
        Some(Audio {
            id: format!("{}{}", Kind::Sounds.mark(), uid(4)), scene_id, start: trim(start, 4), offset: trim(f("skip"), 4), duration: trim(left, 4), volume: trim((10f64.powf((f("db") + shift) / 20.0) * 2.0).clamp(0.0, 2.0), 3),
            ..clip("sfx", s["name"].as_str().unwrap_or("Sound"), &format!("{dir}/{i}.wav"), length)
        })
    }).collect())
}
/// How loud the voice of this film is.
fn level(p: &Project) -> Option<f64> { p.audio.iter().find(|a| a.kind == "narration" && !a.speech.is_empty()).map(|a| speech::hear(&at(&p.id, &a.file), "").level) }
/// Puts music where a voice is easy to follow: further down while it speaks, a little up in the pauses.
pub fn balance(p: &Project, a: &mut Audio) {
    let Some(m) = speech::loudness(&at(&p.id, &a.file)) else { return };
    match level(p) { Some(v) => (a.volume, a.dip) = under_voice(v, m), None => (a.volume, a.dip) = (trim(10f64.powf((ALONE - m) / 20.0).clamp(0.05, 1.5), 2), 0.0) }
}
/// Puts newly made sounds in the place of the old ones. What the person set by hand stays: loudness, muting, fades.
pub fn exchange(p: &mut Project, k: Kind, clips: Vec<Audio>) -> Vec<String> {
    let old: Vec<Audio> = p.audio.iter().filter(|a| made(a, k)).cloned().collect();
    let mut left = old.clone();
    p.audio.retain(|a| !made(a, k));
    for mut c in clips {
        if let Some(i) = left.iter().position(|o| k == Kind::Music || o.name == c.name) {
            let o = left.remove(i);
            c.muted = o.muted;
            if k == Kind::Music { (c.volume, c.dip, c.fade_in, c.fade_out) = (o.volume, o.dip, o.fade_in, o.fade_out) }
        }
        p.audio.push(c);
    }
    old.into_iter().map(|a| a.file).collect()
}
/// Recordings that no version of the film can still need are removed. Undo reaches back a while, so the last few stay.
pub fn tidy(id: &str, keep: &Project) {
    let dir = at(id, "audio/made");
    let mut l: Vec<_> = crate::files::names(&dir).into_iter().map(|n| dir.join(n)).filter(|d| !keep.audio.iter().any(|a| text(&at(id, &a.file)).starts_with(&text(d)))).collect();
    l.sort_by_key(|d| fs::metadata(d).and_then(|m| m.modified()).ok());
    let n = l.len().saturating_sub(6);
    for d in &l[..n] { remove(d) }
}
/// The script that made the sound now in the film.
pub fn script(id: &str, k: Kind) -> Option<String> { fs::read_to_string(at(id, &format!("score/{}", k.file()))).ok() }
pub fn keep_script(id: &str, k: Kind, t: &str) -> Res { write(&at(id, &format!("score/{}", k.file())), t) }
/// Plays a script again after the cut changed. Nothing happens when it would sound the same.
pub fn again(p: &Project, k: Kind) -> Res<Option<Vec<Audio>>> {
    let Some(s) = script(&p.id, k) else { return Ok(None) };
    let key = stamp(p, k, &s);
    if p.audio.iter().any(|a| made(a, k) && a.file.contains(&key)) { return Ok(None) }
    match perform(p, k, &s)? { Ok(m) => Ok(Some(m.clips)), Err(e) => no(e.first().cloned().unwrap_or_default()) }
}
