//! Every manual edit is one of these. Both views send them, and one function applies them.
use crate::fail::Res;
use crate::js::{head, trim};
use crate::model::*;
use crate::shape::{Shape, Shape::*, maybe, obj, one, or_null, part, text};
use crate::timing::{abs_start, snap};
use serde::{Serialize, de::DeserializeOwned};
use serde_json::{Map, Value};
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
        ("scene.override", obj(vec![kind("scene.override"), id(), ("element", key()), ("patch", or_null(obj(override_fields())))])),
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
        // The words are shared out by how much of the caption lies on each side.
        _ => out.captions = cut(&p.captions, |c| c.id == id, |c| {
            let w: Vec<&str> = c.text.split_whitespace().collect();
            let n = (crate::js::round(w.len() as f64 * (len / c.duration)) as usize).max(1).min(w.len().saturating_sub(1));
            let (a, b) = if w.len() < 2 { (c.text.clone(), c.text.clone()) } else { (w[..n].join(" "), w[n..].join(" ")) };
            let k = n.min(c.at.len());
            let after = if w.len() < 2 { vec![] } else { c.at[k..].iter().map(|t| trim(t - len, 4).max(0.0)).collect() };
            (Caption { duration: len, text: a, at: c.at[..k].to_vec(), ..c.clone() }, Caption { id: new.clone(), duration: rest, start: c.start + len, text: b, at: after, ..c.clone() })
        }),
    }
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
fn copy_id(id: &str, new: &str) -> String { let t = format!("{id}-{new}"); crate::js::tail(&t, 40) }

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
            let scene: Scene = over(old, &patch)?;
            let k = if scene.fit == "stretch" { scene.duration / old.duration } else { 1.0 };
            if k != 1.0 {
                for a in out.audio.iter_mut().filter(|a| a.scene_id.as_deref() == Some(id)) { a.start *= k }
                for c in out.captions.iter_mut().filter(|c| c.scene_id.as_deref() == Some(id)) { c.start *= k; c.duration *= k; c.at.iter_mut().for_each(|t| *t *= k) }
            }
            for s in out.scenes.iter_mut().filter(|s| s.id == id) { *s = scene.clone() }
        }
        "scene.move" => {
            let Some(i) = p.scenes.iter().position(|s| s.id == id) else { return Ok(out) };
            let s = out.scenes.remove(i);
            let to = (op.num("to") as usize).min(out.scenes.len());
            out.scenes.insert(to, s);
        }
        "scene.delete" => {
            out.scenes.retain(|s| s.id != id);
            out.audio.retain(|a| a.scene_id.as_deref() != Some(id));
            out.captions.retain(|c| c.scene_id.as_deref() != Some(id));
        }
        "scene.duplicate" => {
            let new = op.str("as");
            let Some(i) = p.scenes.iter().position(|s| s.id == id).filter(|_| !new.is_empty()) else { return Ok(out) };
            let copy = Scene { id: new.into(), name: head(&format!("{} copy", p.scenes[i].name), 80), ..p.scenes[i].clone() };
            out.scenes.insert(i + 1, copy);
            out.audio.extend(p.audio.iter().filter(|a| a.scene_id.as_deref() == Some(id)).map(|a| Audio { id: copy_id(&a.id, new), scene_id: Some(new.into()), ..a.clone() }));
            out.captions.extend(p.captions.iter().filter(|c| c.scene_id.as_deref() == Some(id)).map(|c| Caption { id: copy_id(&c.id, new), scene_id: Some(new.into()), ..c.clone() }));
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
                    Some(f) => { let o = s.overrides.entry(el.into()).or_default(); for (k, v) in f { o.insert(k.clone(), v.clone()); } }
                }
            }
        }
        "audio.add" => { let c: Audio = op.get("clip")?; if !p.audio.iter().any(|x| x.id == c.id) { out.audio.push(c) } }
        "audio.patch" => out.audio = swap(&p.audio, |x| x.id == id, &op.patch())?,
        "audio.delete" => out.audio.retain(|x| x.id != id),
        "split" => out = split(p, op),
        "track.hide" => out.hidden_tracks = toggle(&p.hidden_tracks, op.str("kind"), op.yes("hidden")),
        "track.mute" => out.muted_tracks = toggle(&p.muted_tracks, op.str("kind"), op.yes("muted")),
        "caption.add" => { let c: Caption = op.get("caption")?; if !p.captions.iter().any(|x| x.id == c.id) { out.captions.push(c) } }
        "caption.patch" => {
            out.captions = swap(&p.captions, |x| x.id == id, &op.patch())?;
            // Other words, or another length: the moments of the old words no longer fit.
            for (c, old) in out.captions.iter_mut().zip(&p.captions).filter(|(c, _)| c.id == id) { if c.text != old.text || c.duration != old.duration { c.at.clear() } }
        }
        "caption.delete" => out.captions.retain(|x| x.id != id),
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
