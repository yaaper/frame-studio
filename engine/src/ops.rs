//! Every manual edit is one of these. Both views send them, and one function applies them.
use crate::fail::Res;
use crate::js::{head, trim};
use crate::model::*;
use crate::shape::{Shape, Shape::*, maybe, obj, one, or_null, part, text};
use crate::timing::{abs_start, drawn_at, pace, scene_start, shown, snap};
use regex::Regex;
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Map, Value};
use std::collections::HashMap;
use std::sync::LazyLock;

pub static OP: LazyLock<Shape> = LazyLock::new(|| {
    let id = || ("id", scene_id());
    let key = || text(60);
    let kind = |k: &str| ("type", Is(Value::from(k)));
    let less = |f: Fields, gone: &[&str]| obj(part(f.into_iter().filter(|(k, _)| !gone.contains(k)).collect()));
    By("type", vec![
        ("project.patch", obj(vec![kind("project.patch"), ("patch", obj(part(vec![("name", Text(1, 100)), ("fps", Of(FPS)), ("normalize", Bool), ("publish", publish())])))])),
        ("scene.patch", obj(vec![kind("scene.patch"), id(), ("patch", obj(part(vec![("name", Text(1, 80)), ("description", text(1200)), ("duration", Num(0.5, 120.0)), ("fit", one(&["stretch", "hold"])), ("transition", transition())])))])),
        ("scene.move", obj(vec![kind("scene.move"), id(), ("to", Int(0.0, 100.0))])),
        ("scene.delete", obj(vec![kind("scene.delete"), id()])),
        ("scene.duplicate", obj(vec![kind("scene.duplicate"), id(), ("as", maybe(scene_id()))])),
        ("scene.rev", obj(vec![kind("scene.rev"), id(), ("rev", Int(1.0, 9e15))])),
        ("scene.cut", obj(vec![kind("scene.cut"), id(), ("at", Num(0.0, 3600.0)), ("as", maybe(scene_id()))])),
        ("scene.trim", obj(vec![kind("scene.trim"), id(), ("by", Num(-120.0, 120.0))])),
        ("scene.aside", obj(vec![kind("scene.aside"), id()])),
        ("scene.back", obj(vec![kind("scene.back"), id(), ("to", maybe(Int(0.0, 100.0)))])),
        ("bin.delete", obj(vec![kind("bin.delete"), id()])),
        ("scene.override", obj(vec![kind("scene.override"), id(), ("element", key()), ("patch", or_null(obj(part(own_fields().into_iter().map(|(k, s)| (k, or_null(s))).collect()))))])),
        ("scene.mark", obj(vec![kind("scene.mark"), id(), ("element", key()), ("patch", obj(part(vec![("name", or_null(Text(1, 60))), ("locked", Bool)])))])),
        ("split", obj(vec![kind("split"), ("what", one(&["audio", "caption", "layer"])), ("id", key()), ("at", Num(0.0, 3600.0)), ("as", key())])),
        ("audio.add", obj(vec![kind("audio.add"), ("clip", obj(audio_fields()))])),
        ("audio.patch", obj(vec![kind("audio.patch"), ("id", key()), ("patch", less(audio_fields(), &["id", "file", "source", "raw", "speed", "level", "clean", "speech", "said", "loud"]))])),
        ("audio.delete", obj(vec![kind("audio.delete"), ("id", key())])),
        ("track.mute", obj(vec![kind("track.mute"), ("kind", one(AUDIO_KINDS)), ("muted", Bool)])),
        ("track.hide", obj(vec![kind("track.hide"), ("kind", one(HIDEABLE)), ("hidden", Bool)])),
        ("caption.add", obj(vec![kind("caption.add"), ("caption", obj(caption_fields()))])),
        ("caption.patch", obj(vec![kind("caption.patch"), ("id", key()), ("patch", less(caption_fields(), &["id", "at"]))])),
        ("caption.delete", obj(vec![kind("caption.delete"), ("id", key())])),
        ("caption.style", obj(vec![kind("caption.style"), ("patch", less(caption_style_fields(), &[]))])),
        ("layer.add", obj(vec![kind("layer.add"), ("layer", obj(layer_fields()))])),
        ("layer.patch", obj(vec![kind("layer.patch"), ("id", key()), ("patch", less(layer_fields(), &["id", "kind", "file"]))])),
        ("layer.move", obj(vec![kind("layer.move"), ("id", key()), ("to", Int(0.0, 100.0))])),
        ("layer.delete", obj(vec![kind("layer.delete"), ("id", key())])),
        ("wish.add", obj(vec![kind("wish.add"), ("wish", wish())])),
        ("wish.patch", obj(vec![kind("wish.patch"), ("id", key()), ("patch", obj(part(vec![("text", text(1000)), ("element", or_null(text(60))), ("files", crate::shape::list(Path, 0, 6))])))])),
        ("wish.delete", obj(vec![kind("wish.delete"), ("id", key())])),
    ])
});

/// An edit that has been checked.
#[derive(Clone, Debug)]
pub struct Op(pub Map<String, Value>);
impl Op {
    pub fn read(v: &Value) -> Res<Op> { shaped(&OP, v).map(Op) }
    pub fn kind(&self) -> &str { self.str("type") }
    pub fn str(&self, k: &str) -> &str { self.0.get(k).and_then(Value::as_str).unwrap_or("") }
    pub fn num(&self, k: &str) -> f64 { self.0.get(k).and_then(Value::as_f64).unwrap_or(0.0) }
    fn yes(&self, k: &str) -> bool { self.0.get(k).and_then(Value::as_bool).unwrap_or(false) }
    fn patch(&self) -> Map<String, Value> { self.0.get("patch").and_then(Value::as_object).cloned().unwrap_or_default() }
    fn get<T: DeserializeOwned>(&self, k: &str) -> Res<T> { Ok(serde_json::from_value(self.0.get(k).cloned().unwrap_or(Value::Null))?) }
    pub fn with(mut self, k: &str, v: impl Into<Value>) -> Op { self.0.insert(k.into(), v.into()); self }
}
/// Lays the fields that were sent over the ones that are there.
pub fn over<T: Serialize + DeserializeOwned>(old: &T, patch: &Map<String, Value>) -> Res<T> {
    let mut v = serde_json::to_value(old)?;
    if let Some(m) = v.as_object_mut() { for (k, x) in patch { m.insert(k.clone(), x.clone()); } }
    Ok(serde_json::from_value(v)?)
}
pub fn next_scene_id<'a>(taken: impl Iterator<Item = &'a str>) -> String {
    let top = taken.filter_map(|t| t.get(6..).and_then(|n| n.parse::<u32>().ok())).max().unwrap_or(0);
    format!("scene-{:03}", top + 1)
}
/// A locked part cannot be changed by hand. Showing and hiding it is still fine.
fn only_hides(patch: Option<&Map<String, Value>>) -> bool { patch.is_some_and(|p| p.keys().all(|k| k == "hidden")) }
fn shut(p: &Project, layer: &str) -> bool { p.layers.iter().any(|l| l.id == layer && l.locked) }
/// Shortest piece a cut may leave behind.
const MIN_PIECE: f64 = 0.1;
fn place(p: &Project, what: &str, id: &str) -> Option<(f64, f64)> {
    match what {
        "audio" => p.audio.iter().find(|x| x.id == id).map(|c| (abs_start(p, c.scene_id.as_deref(), c.start), c.duration)),
        "caption" => p.captions.iter().find(|x| x.id == id).map(|c| (abs_start(p, c.scene_id.as_deref(), c.start), c.duration)),
        _ => p.layers.iter().find(|x| x.id == id).map(|c| (c.start, c.duration)),
    }
}
pub fn can_split(p: &Project, what: &str, id: &str, at: f64) -> bool {
    match place(p, what, id) { Some((start, len)) => !(what == "layer" && shut(p, id)) && at - start >= MIN_PIECE && start + len - at >= MIN_PIECE, None => false }
}
fn cut<T: Clone>(list: &[T], is: impl Fn(&T) -> bool, two: impl Fn(&T) -> (T, T)) -> Vec<T> {
    list.iter().flat_map(|c| if is(c) { let (a, b) = two(c); vec![a, b] } else { vec![c.clone()] }).collect()
}
fn split(p: &Project, op: &Op) -> Project {
    let (what, id, at, new) = (op.str("what"), op.str("id"), op.num("at"), op.str("as").to_string());
    let used = p.audio.iter().map(|x| &x.id).chain(p.captions.iter().map(|x| &x.id)).chain(p.layers.iter().map(|x| &x.id)).any(|x| *x == new);
    if used || !can_split(p, what, id, at) { return p.clone() }
    let Some((start, whole)) = place(p, what, id) else { return p.clone() };
    let len = trim(at - start, 4);
    let rest = trim(whole - len, 4);
    let mut out = p.clone();
    match what {
        "audio" => out.audio = cut(&p.audio, |c| c.id == id, |c| (Audio { duration: len, fade_out: 0.0, ..c.clone() }, Audio { id: new.clone(), duration: rest, start: c.start + len, offset: c.offset + len, fade_in: 0.0, ..c.clone() })),
        "layer" => out.layers = cut(&p.layers, |c| c.id == id, |c| (Layer { duration: len, ..c.clone() }, Layer { id: new.clone(), duration: rest, start: c.start + len, enter: "none".into(), ..c.clone() })),
        _ => out.captions = cut(&p.captions, |c| c.id == id, |c| { let (a, b) = share_words(c, len); (Caption { duration: len, ..a }, Caption { id: new.clone(), duration: rest, start: c.start + len, ..b }) }),
    }
    out
}
/// The words of a caption that is cut, shared out by how much of it lies on each side.
fn share_words(c: &Caption, len: f64) -> (Caption, Caption) {
    let w: Vec<&str> = c.text.split_whitespace().collect();
    let n = (crate::js::round(w.len() as f64 * len / c.duration) as usize).max(1).min(w.len().saturating_sub(1));
    if w.len() < 2 { return (Caption { at: c.at.iter().take(1).copied().collect(), ..c.clone() }, Caption { at: vec![], ..c.clone() }) }
    let k = n.min(c.at.len());
    (Caption { text: w[..n].join(" "), at: c.at[..k].to_vec(), ..c.clone() }, Caption { text: w[n..].join(" "), at: c.at[k..].iter().map(|t| trim(t - len, 4).max(0.0)).collect(), ..c.clone() })
}

fn four(v: f64) -> f64 { trim(v, 4) }
/// Shortest scene, shortest sound, and the last moment of a drawing that a held picture may still show.
const MIN_SCENE: f64 = 0.5;
const MIN_SOUND: f64 = 0.05;
const LAST: f64 = 0.02;
fn mine(k: &Option<String>, id: &str) -> bool { k.as_deref() == Some(id) }
pub fn can_cut(p: &Project, id: &str, at: f64) -> bool {
    let Some(s) = p.scene(id).filter(|s| s.rev > 0 && p.scenes.len() < MAX_SCENES) else { return false };
    let len = four(snap(at - scene_start(p, id), p.fps));
    len >= MIN_SCENE && four(s.duration - len) >= MIN_SCENE
}
/// “The note” becomes “The note” and “The note, part 2”.
fn next_part(name: &str) -> String {
    let (bare, n) = name.rsplit_once(", part ").and_then(|(b, n)| n.parse::<u32>().ok().filter(|_| n.bytes().all(|c| c.is_ascii_digit())).map(|n| (b, n + 1))).unwrap_or((name, 2));
    format!("{}, part {n}", head(bare, 70))
}
/// Each half keeps the part of the plan that happens in it, in the time of the drawing. Words that are recorded are in the recording, not in the plan.
fn share_plan(p: &Project, s: &Scene, len: f64, own: f64) -> (Option<Plan>, Option<Plan>) {
    let Some(plan) = &s.plan else { return (None, None) };
    let recorded = p.audio.iter().any(|a| a.kind == "narration" && mine(&a.scene_id, &s.id)) || p.captions.iter().any(|c| c.id.starts_with("vo-") && mine(&c.scene_id, &s.id));
    let w: Vec<&str> = if recorded { vec![] } else { plan.words.split_whitespace().collect() };
    let n = (crate::js::round(w.len() as f64 * len / s.duration) as usize).min(w.len());
    let beats = |after: bool| plan.beats.iter().filter(|b| (b.at >= own) == after).cloned().collect();
    (Some(Plan { ends: String::new(), beats: beats(false), words: w[..n].join(" "), ..plan.clone() }), Some(Plan { starts: String::new(), beats: beats(true), words: w[n..].join(" "), ..plan.clone() }))
}
/// Cuts a scene in two. Both halves go on showing the same drawing, and its sounds and captions are divided between them.
fn cut_scene(p: &Project, id: &str, at: f64, new: &str) -> Project {
    let Some(s) = p.scene(id).filter(|_| !new.is_empty() && can_cut(p, id, at) && p.scene(new).is_none()) else { return p.clone() };
    let len = four(snap(at - scene_start(p, id), p.fps));
    let (from, to) = shown(s);
    let own = four(drawn_at(s, len).min(to - LAST).max(from));
    let (plan, plan_after) = share_plan(p, s, len, own);
    let first = Scene { duration: len, show: Some(Span { from, to: own }), plan, ..s.clone() };
    let second = Scene { id: new.into(), name: next_part(&s.name), duration: four(s.duration - len), show: Some(Span { from: own, to }), transition: Transition::cut(), plan: plan_after, front: None, of: Some(s.of.clone().unwrap_or(s.id.clone())), ..s.clone() };
    let mut copy_id = copy_ids(new);
    let mut out = p.clone();
    out.scenes = p.scenes.iter().flat_map(|x| if x.id == id { vec![first.clone(), second.clone()] } else { vec![x.clone()] }).collect();
    out.audio = p.audio.iter().flat_map(|c| {
        if !mine(&c.scene_id, id) || c.start + c.duration <= len + MIN_SOUND { return vec![c.clone()] }
        if c.start >= len - MIN_SOUND { return vec![Audio { scene_id: Some(new.into()), start: four((c.start - len).max(0.0)), ..c.clone() }] }
        let first = four(len - c.start);
        vec![Audio { duration: first, fade_out: 0.0, ..c.clone() }, Audio { id: copy_id(&c.id), scene_id: Some(new.into()), start: 0.0, offset: four(c.offset + first), duration: four(c.duration - first), fade_in: 0.0, ..c.clone() }]
    }).collect();
    out.captions = p.captions.iter().flat_map(|c| {
        if !mine(&c.scene_id, id) || c.start + c.duration <= len + MIN_PIECE { return vec![c.clone()] }
        if c.start >= len - MIN_PIECE { return vec![Caption { scene_id: Some(new.into()), start: four((c.start - len).max(0.0)), ..c.clone() }] }
        let first = four(len - c.start);
        let (a, b) = share_words(c, first);
        vec![Caption { duration: first, ..a }, Caption { id: copy_id(&c.id), scene_id: Some(new.into()), start: 0.0, duration: four(c.duration - first), ..b }]
    }).collect();
    for w in out.wishes.iter_mut().filter(|w| mine(&w.scene_id, id)) { if let Some(t) = w.t.filter(|t| *t >= len) { w.scene_id = Some(new.into()); w.t = Some(four(t - len)) } }
    out.chapters = chaptered(p, &out.scenes, None);
    out
}
/// What a sound and a caption have in common when the front of their scene moves.
trait Clip: Clone {
    fn id(&self) -> &str;
    fn scene(&self) -> Option<&str>;
    fn start(&self) -> f64;
    fn at(self, start: f64) -> Self;
    /// Without its first seconds. Nothing when too little is left of it.
    fn without(self, lost: f64) -> Option<Self>;
    /// As it was before a trim took its beginning, `was` seconds from the old front. Nothing when that is not what happened to it.
    fn again(&self, old: &Self, was: f64) -> Option<Self>;
}
impl Clip for Audio {
    fn id(&self) -> &str { &self.id }
    fn scene(&self) -> Option<&str> { self.scene_id.as_deref() }
    fn start(&self) -> f64 { self.start }
    fn at(self, start: f64) -> Self { Audio { start, ..self } }
    fn without(self, lost: f64) -> Option<Self> { let left = four(self.duration - lost); (left >= MIN_SOUND).then(|| Audio { start: 0.0, duration: left, offset: four(self.offset + lost), fade_in: 0.0, ..self }) }
    fn again(&self, old: &Self, was: f64) -> Option<Self> { let lost = four(self.offset - old.offset); (self.file == old.file && lost > 0.0).then(|| Audio { start: four(was - lost), offset: old.offset, duration: four(self.duration + lost), fade_in: old.fade_in, ..self.clone() }) }
}
impl Clip for Caption {
    fn id(&self) -> &str { &self.id }
    fn scene(&self) -> Option<&str> { self.scene_id.as_deref() }
    fn start(&self) -> f64 { self.start }
    fn at(self, start: f64) -> Self { Caption { start, ..self } }
    fn without(self, lost: f64) -> Option<Self> { let left = four(self.duration - lost); (left >= MIN_PIECE).then(|| Caption { start: 0.0, duration: left, at: self.at.iter().map(|t| four((t - lost).max(0.0))).collect(), ..self }) }
    fn again(&self, old: &Self, was: f64) -> Option<Self> {
        let lost = four(was - old.start);
        let at = if self.at.is_empty() || old.at.is_empty() { self.at.clone() } else { old.at.iter().take(self.at.len()).copied().collect() };
        (lost > 0.0).then(|| Caption { start: old.start, duration: four(self.duration + lost), at, ..self.clone() })
    }
}
/// Lays the clips of a scene out again as they were before anything was taken off its front, and then takes off `off` seconds.
/// Gives back all clips, and those that lost something, to be given back.
fn trimmed<T: Clip>(l: &[T], id: &str, kept: &[T], was: f64, off: f64) -> (Vec<T>, Vec<T>) {
    let mut front = vec![];
    let mut lay = |c: T| {
        let start = four(c.start() - off);
        if start >= 0.0 { return Some(c.at(start)) }
        let first = c.start().max(0.0);
        front.push(c.clone().at(first));
        c.without(-start)
    };
    let mut now: Vec<T> = l.iter().filter_map(|c| {
        if c.scene() != Some(id) { return Some(c.clone()) }
        let old = kept.iter().find(|o| c.start() < 1e-4 && o.id() == c.id());
        lay(old.and_then(|o| c.again(o, was)).unwrap_or_else(|| c.clone().at(four(c.start() + was))))
    }).collect();
    now.extend(kept.iter().filter(|o| !l.iter().any(|c| c.id() == o.id())).cloned().filter_map(lay));
    (now, front)
}
/// Takes seconds off the front of a scene, or gives them back. Its sounds and captions stay with the picture they belong to,
/// and what they lose is kept, to be given back with it.
fn trim_scene(p: &Project, id: &str, by: f64) -> Project {
    let Some(s) = p.scene(id).filter(|s| s.rev > 0) else { return p.clone() };
    let ((from, to), k) = (shown(s), pace(s));
    let d = four(snap((s.duration - MIN_SCENE).min(by.max(if k > 0.0 { -from / k } else { 0.0 })), p.fps));
    if d == 0.0 { return p.clone() }
    let own = four((from + d * k).min(to - LAST).max(0.0));
    let mut out = p.clone();
    let was = s.front.as_ref().map_or(0.0, |f| f.by);
    let off = four(was + d);
    let (audio, captions);
    (out.audio, audio) = trimmed(&p.audio, id, s.front.as_ref().map_or(&[], |f| &f.audio), was, off);
    (out.captions, captions) = trimmed(&p.captions, id, s.front.as_ref().map_or(&[], |f| &f.captions), was, off);
    let front = (!audio.is_empty() || !captions.is_empty()).then_some(Front { by: off, audio, captions });
    for x in out.scenes.iter_mut().filter(|x| x.id == id) { x.duration = four(s.duration - d); x.show = (own > 0.0 || to < s.authored).then_some(Span { from: own, to }); x.front = front.clone() }
    for w in out.wishes.iter_mut().filter(|w| mine(&w.scene_id, id)) { w.t = w.t.map(|t| four((t - d).max(0.0))) }
    out
}
/// A chapter begins with a scene. When that scene goes somewhere else, the chapter begins with the one after it.
fn chaptered(p: &Project, scenes: &[Scene], gone: Option<&str>) -> Vec<Chapter> {
    let first = |id: &str| p.chapters.iter().any(|c| c.scene == id);
    let mut out: Vec<Chapter> = p.chapters.iter().filter_map(|c| {
        let i = p.scenes.iter().position(|s| s.id == c.scene)?;
        let i = if gone == Some(c.scene.as_str()) { p.scenes.get(i + 1).filter(|n| !first(&n.id)).map(|_| i + 1)? } else { i };
        Some(Chapter { scene: p.scenes[i].id.clone(), ..c.clone() })
    }).collect();
    if let (Some(c), Some(s)) = (out.first_mut(), scenes.first()) { c.scene = s.id.clone() }
    out
}
fn toggle(l: &[String], k: &str, on: bool) -> Vec<String> {
    let mut out: Vec<String> = l.iter().filter(|x| on || *x != k).cloned().collect();
    if on && !out.iter().any(|x| x == k) { out.push(k.into()) }
    out
}
fn swap<T: Clone + Serialize + DeserializeOwned>(l: &[T], is: impl Fn(&T) -> bool, patch: &Map<String, Value>) -> Res<Vec<T>> {
    l.iter().map(|x| if is(x) { over(x, patch) } else { Ok(x.clone()) }).collect()
}
/// New ids for clips that are copied into another scene. The beginning of an id stays, because it tells what made the clip.
fn copy_ids(new: &str) -> impl FnMut(&str) -> String {
    static OLD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(-scene-\d{3}(-\d+)?)+$").unwrap());
    let mut made: HashMap<String, String> = HashMap::new();
    move |id| {
        if let Some(had) = made.get(id) { return had.clone() }
        let bare = OLD.replace(id, "");
        let next = (1..).map(|n| { let end = if n > 1 { format!("-{new}-{n}") } else { format!("-{new}") }; format!("{}{end}", head(&bare, 40 - end.len())) }).find(|t| !made.values().any(|m| m == t)).unwrap_or_default();
        made.insert(id.into(), next.clone());
        next
    }
}
/// A clip that was thrown away does not come back with the front of its scene.
fn forget(l: &mut [Scene], clip: &str) {
    for s in l {
        let Some(f) = s.front.as_mut() else { continue };
        f.audio.retain(|c| c.id != clip);
        f.captions.retain(|c| c.id != clip);
        if f.audio.is_empty() && f.captions.is_empty() { s.front = None }
    }
}

pub fn apply(p: &Project, op: &Op) -> Res<Project> {
    let id = op.str("id");
    let mut out = p.clone();
    match op.kind() {
        "project.patch" => return over(p, &op.patch()),
        "scene.patch" => {
            let Some(old) = p.scene(id) else { return Ok(out) };
            let mut patch = op.patch();
            if let Some(d) = patch.get("duration").and_then(Value::as_f64) {
                let d = snap(d, p.fps).max(0.5);
                patch.insert("duration".into(), d.into());
                // An undrawn scene is animated to its final length, so both lengths move together.
                if old.rev == 0 { patch.insert("authored".into(), d.into()); }
            }
            let mut scene: Scene = over(old, &patch)?;
            let k = if scene.fit == "stretch" { scene.duration / old.duration } else { 1.0 };
            if k != 1.0 {
                let sound = |a: &mut Audio| a.start *= k;
                let words = |c: &mut Caption| { c.start *= k; c.duration *= k; c.at.iter_mut().for_each(|t| *t *= k) };
                out.audio.iter_mut().filter(|a| mine(&a.scene_id, id)).for_each(sound);
                out.captions.iter_mut().filter(|c| mine(&c.scene_id, id)).for_each(words);
                if let Some(f) = scene.front.as_mut() { f.by *= k; f.audio.iter_mut().for_each(sound); f.captions.iter_mut().for_each(words) }
            }
            for s in out.scenes.iter_mut().filter(|s| s.id == id) { *s = scene.clone() }
        }
        "scene.move" => {
            let Some(i) = p.scenes.iter().position(|s| s.id == id) else { return Ok(out) };
            let s = out.scenes.remove(i);
            let to = (op.num("to") as usize).min(out.scenes.len());
            out.scenes.insert(to, s);
            out.chapters = chaptered(p, &out.scenes, Some(id));
        }
        "scene.cut" => out = cut_scene(p, id, op.num("at"), op.str("as")),
        "scene.trim" => out = trim_scene(p, id, op.num("by")),
        "scene.aside" => {
            let Some(home) = p.scenes.iter().position(|s| s.id == id).filter(|_| p.scenes.len() > 1) else { return Ok(out) };
            let scene = out.scenes.remove(home);
            let (audio, rest) = out.audio.into_iter().partition(|a| mine(&a.scene_id, id));
            let (captions, others) = out.captions.into_iter().partition(|c| mine(&c.scene_id, id));
            (out.audio, out.captions) = (rest, others);
            out.chapters = chaptered(p, &out.scenes, Some(id));
            out.bin.push(Aside { scene, home: home as u32, audio, captions });
        }
        "scene.back" => {
            let Some(i) = p.bin.iter().position(|b| b.scene.id == id).filter(|_| p.scene(id).is_none()) else { return Ok(out) };
            let b = out.bin.remove(i);
            let to = op.0.get("to").and_then(Value::as_u64).unwrap_or(b.home.into()) as usize;
            out.scenes.insert(to.min(out.scenes.len()), b.scene);
            out.audio.extend(b.audio);
            out.captions.extend(b.captions);
            out.chapters = chaptered(p, &out.scenes, None);
        }
        "bin.delete" => out.bin.retain(|b| b.scene.id != id),
        "scene.delete" => {
            out.scenes.retain(|s| s.id != id);
            out.chapters = chaptered(p, &out.scenes, Some(id));
            out.audio.retain(|a| a.scene_id.as_deref() != Some(id));
            out.captions.retain(|c| c.scene_id.as_deref() != Some(id));
        }
        "scene.duplicate" => {
            let new = op.str("as");
            let Some(i) = p.scenes.iter().position(|s| s.id == id).filter(|_| !new.is_empty()) else { return Ok(out) };
            let mut copy_id = copy_ids(new);
            let mut sounds = |l: Vec<Audio>| -> Vec<Audio> { l.into_iter().map(|a| Audio { id: copy_id(&a.id), scene_id: Some(new.into()), ..a }).collect() };
            let audio = sounds(p.audio.iter().filter(|a| mine(&a.scene_id, id)).cloned().collect());
            let kept = p.scenes[i].front.clone().map(|f| (f.by, sounds(f.audio), f.captions));
            let mut words = |l: Vec<Caption>| -> Vec<Caption> { l.into_iter().map(|c| Caption { id: copy_id(&c.id), scene_id: Some(new.into()), ..c }).collect() };
            let captions = words(p.captions.iter().filter(|c| mine(&c.scene_id, id)).cloned().collect());
            let front = kept.map(|(by, audio, l)| Front { by, audio, captions: words(l) });
            let copy = Scene { id: new.into(), name: head(&format!("{} copy", p.scenes[i].name), 80), front, of: None, ..p.scenes[i].clone() };
            out.scenes.insert(i + 1, copy);
            out.chapters = chaptered(p, &out.scenes, None);
            out.audio.extend(audio);
            out.captions.extend(captions);
        }
        "scene.rev" => for s in out.scenes.iter_mut().filter(|s| s.id == id) { s.rev = op.num("rev") as u32; s.state = "ready".into(); s.problems.clear() },
        "scene.mark" => {
            let (el, patch) = (op.str("element"), op.patch());
            for s in out.scenes.iter_mut().filter(|s| s.id == id) {
                let old = s.marks.shift_remove(el).unwrap_or_default();
                let name = if patch.contains_key("name") { patch["name"].as_str().map(String::from) } else { old.name };
                let locked = patch.get("locked").and_then(Value::as_bool).or(old.locked).filter(|l| *l);
                let mark = Mark { name: name.filter(|n| !n.is_empty()), locked };
                if mark != Mark::default() { s.marks.insert(el.into(), mark); }
            }
        }
        "scene.override" => {
            let el = op.str("element");
            let patch = op.0.get("patch").and_then(Value::as_object);
            if p.scene(id).and_then(|s| s.marks.get(el)).and_then(|m| m.locked) == Some(true) && !only_hides(patch) { return Ok(out) }
            for s in out.scenes.iter_mut().filter(|s| s.id == id) {
                match patch {
                    None => { s.overrides.shift_remove(el); }
                    // Nothing in place of a property takes the person's own value away.
                    Some(f) => {
                        let mut o: Map<String, Value> = s.overrides.get(el).into_iter().flatten().filter(|(k, _)| !f.contains_key(*k)).map(|(k, v)| (k.clone(), v.clone())).collect();
                        o.extend(f.iter().filter(|(_, v)| !v.is_null()).map(|(k, v)| (k.clone(), v.clone())));
                        if o.is_empty() { s.overrides.shift_remove(el); } else { s.overrides.insert(el.into(), o); }
                    }
                }
            }
        }
        "audio.add" => { let c: Audio = op.get("clip")?; if !p.audio.iter().any(|x| x.id == c.id) { out.audio.push(c) } }
        "audio.patch" => out.audio = swap(&p.audio, |x| x.id == id, &op.patch())?,
        "audio.delete" => { out.audio.retain(|x| x.id != id); forget(&mut out.scenes, id) }
        "split" => out = split(p, op),
        "track.hide" => out.hidden_tracks = toggle(&p.hidden_tracks, op.str("kind"), op.yes("hidden")),
        "track.mute" => out.muted_tracks = toggle(&p.muted_tracks, op.str("kind"), op.yes("muted")),
        "caption.add" => { let c: Caption = op.get("caption")?; if !p.captions.iter().any(|x| x.id == c.id) { out.captions.push(c) } }
        "caption.patch" => {
            out.captions = swap(&p.captions, |x| x.id == id, &op.patch())?;
            // Other words, or another length: the moments of the old words no longer fit.
            for (c, old) in out.captions.iter_mut().zip(&p.captions).filter(|(c, _)| c.id == id) { if c.text != old.text || c.duration != old.duration { c.at.clear() } }
        }
        "caption.delete" => { out.captions.retain(|x| x.id != id); forget(&mut out.scenes, id) }
        "caption.style" => out.caption_style = over(&p.caption_style, &op.patch())?,
        "layer.add" => { let l: Layer = op.get("layer")?; if !p.layers.iter().any(|x| x.id == l.id) { out.layers.push(l) } }
        "layer.patch" => {
            let f = op.patch();
            let opens = f.get("locked").and_then(Value::as_bool) == Some(false);
            if !shut(p, id) || opens || only_hides(Some(&f)) { out.layers = swap(&p.layers, |x| x.id == id, &f)? }
        }
        "layer.move" => {
            let Some(i) = p.layers.iter().position(|l| l.id == id) else { return Ok(out) };
            let l = out.layers.remove(i);
            let to = (op.num("to") as usize).min(out.layers.len());
            out.layers.insert(to, l);
        }
        "layer.delete" => if !shut(p, id) { out.layers.retain(|x| x.id != id) },
        "wish.add" => {
            let w: Wish = op.get("wish")?;
            if p.wishes.iter().any(|x| x.id == w.id) { return Ok(out) }
            // A list that is full loses what is finished.
            if out.wishes.len() >= 300 { out.wishes.retain(|x| x.state != "done") }
            out.wishes.push(w.written());
        }
        "wish.patch" => {
            let f = op.patch();
            for w in out.wishes.iter_mut().filter(|w| w.id == id && w.state != "working") {
                *w = w.clone().written();
                if let Some(t) = f.get("text").and_then(Value::as_str) { w.text = t.into() }
                if let Some(e) = f.get("element") { w.element = e.as_str().filter(|e| !e.is_empty()).map(String::from) }
                if let Some(l) = f.get("files") { w.files = serde_json::from_value(l.clone())? }
            }
        }
        "wish.delete" => out.wishes.retain(|w| w.id != id || w.state == "working"),
        other => return crate::fail::no(format!("No edit called {other}")),
    }
    Ok(out)
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[test]
    fn a_caption_keeps_the_moments_of_its_words_as_long_as_they_fit() {
        let p: Project = shaped(&crate::model::PROJECT, &json!({"schema": 1, "id": "test-film", "name": "T", "brief": {"story": "A long enough story", "style": "stickman"}, "width": 1080, "height": 1920, "createdAt": 0, "updatedAt": 0,
            "scenes": [{"id": "scene-001", "name": "S", "description": "", "duration": 4, "authored": 4, "rev": 1}], "captions": [{"id": "vo-1", "text": "one two three four", "sceneId": "scene-001", "start": 1, "duration": 2, "at": [0, 0.4, 1.2, 1.6]}]})).unwrap();
        let after = |op: Value| apply(&p, &Op::read(&op).unwrap()).unwrap().captions.into_iter().map(|c| (c.text, c.at)).collect::<Vec<_>>();
        let words = |t: &str, l: &[f64]| (t.to_string(), l.to_vec());
        assert_eq!(after(json!({"type": "split", "what": "caption", "id": "vo-1", "at": 2, "as": "new"})), [words("one two", &[0.0, 0.4]), words("three four", &[0.2, 0.6])]);
        assert_eq!(after(json!({"type": "scene.patch", "id": "scene-001", "patch": {"duration": 8}})), [words("one two three four", &[0.0, 0.8, 2.4, 3.2])]);
        assert_eq!(after(json!({"type": "caption.patch", "id": "vo-1", "patch": {"start": 2}}))[0].1.len(), 4);
        for patch in [json!({"text": "one two three five"}), json!({"duration": 1})] { assert!(after(json!({"type": "caption.patch", "id": "vo-1", "patch": patch}))[0].1.is_empty()) }
    }
}
