//! Joins the scenes into one film page. The preview, the checks and the exporter all load the same page.
use crate::js::{self, num};
use crate::looks::{fonts, look};
use crate::model::{Audio, Project, Scene, Span};
use crate::timing::{abs_start, four, pace, scene_start, seen_at, shown, total};
use indexmap::IndexMap;
use regex::Regex;
use serde::Serialize;
use serde_json::{Map, Value, json};
use std::sync::LazyLock;

/// The address of a file as the page sees it. Windows gives every app address a web form.
pub fn origin(host: &str) -> String { if cfg!(windows) { format!("http://reel.{host}") } else { format!("reel://{host}") } }
/// No network, no plugins, nothing outside the project folder. Holds in preview and in export.
/// A locked page has no origin of its own, so the one address it may load from is spelled out.
pub fn scene_policy(id: &str) -> String {
    let own = origin(&format!("p-{id}"));
    format!("default-src 'none'; script-src {own} 'unsafe-inline'; style-src {own} 'unsafe-inline'; img-src {own} data: blob:; font-src {own} data:; media-src {own}; connect-src {own}; form-action 'none'; base-uri 'none'")
}
fn esc(s: &str) -> String { s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;") }
fn data(v: &Value) -> String { js::json(v).replace('<', "\\u003c").replace(['\u{2028}', '\u{2029}'], " ") }
fn n(v: f64) -> String { num(four(v)) }

pub fn font_faces(prefix: &str) -> String {
    fonts().iter().map(|(family, f)| format!("@font-face{{font-family:\"{family}\";src:url(\"{prefix}{}\");font-weight:{};{}font-display:block}}", f.file, f.weight, f.stretch.as_ref().map(|s| format!("font-stretch:{s};")).unwrap_or_default())).collect::<Vec<_>>().join("\n")
}
/// Splits a scene file into artwork and script.
pub fn split_scene(html: &str) -> (String, String) {
    static SCRIPT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?is)<script\b[^>]*>(.*?)</script>").unwrap());
    let scripts: Vec<&str> = SCRIPT.captures_iter(html).map(|c| c.get(1).map_or("", |m| m.as_str())).collect();
    (SCRIPT.replace_all(html, "").trim().to_string(), scripts.join("\n;\n"))
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clip { pub file: String, pub kind: String, pub start: f64, pub offset: f64, pub duration: f64, pub volume: f64, pub fade_in: f64, pub fade_out: f64,
    /// Makes room for a voice: moments of the film and how much of the sound is left there, with straight lines in between.
    #[serde(skip_serializing_if = "Vec::is_empty")] pub duck: Vec<(f64, f64)>,
}
/// Where someone speaks in the film. Breaths and short pauses count as speech, or the music would pump.
fn talk(p: &Project) -> Vec<Span> {
    let mut l: Vec<Span> = p.audio.iter().filter(|a| a.kind == "narration" && !a.muted && a.volume > 0.0).flat_map(|a| {
        let start = abs_start(p, a.scene_id.as_deref(), a.start);
        let whole = [Span { from: a.offset, to: a.offset + a.duration }];
        // A recording nobody has listened to counts as speech from end to end.
        let parts = if a.speech.is_empty() { whole.to_vec() } else { a.speech.clone() };
        parts.into_iter().map(move |s| Span { from: start + (s.from - a.offset).max(0.0), to: start + (s.to - a.offset).min(a.duration) }).filter(|s| s.to > s.from).collect::<Vec<_>>()
    }).collect();
    l.sort_by(|a, b| a.from.total_cmp(&b.from));
    let mut out: Vec<Span> = vec![];
    for s in l { match out.last_mut() { Some(o) if s.from - o.to < EARLY + DOWN + UP => o.to = o.to.max(s.to), _ => out.push(s) } }
    out
}
/// The music goes down just before a word, quickly, and comes back slowly. All in seconds.
const EARLY: f64 = 0.08;
const DOWN: f64 = 0.07;
const UP: f64 = 0.45;
fn duck(p: &Project, a: &Audio) -> Vec<(f64, f64)> {
    if a.kind != "music" || a.dip <= 0.0 || p.muted_tracks.iter().any(|t| t == "narration") { return vec![] }
    let low = four(1.0 - a.dip);
    talk(p).iter().flat_map(|s| [(four(s.from - EARLY - DOWN), 1.0), (four(s.from - EARLY), low), (four(s.to), low), (four(s.to + UP), 1.0)]).collect()
}
/// The words that are said while a scene is on, from its first moment on the timeline.
fn spoken(p: &Project, s: &Scene) -> Vec<(String, f64)> {
    let from = scene_start(p, &s.id);
    let mut l: Vec<(String, f64)> = p.audio.iter().filter(|a| a.kind == "narration" && !a.muted).flat_map(|a| {
        let start = abs_start(p, a.scene_id.as_deref(), a.start);
        a.said.iter().filter(|w| w.at >= a.offset - 0.02 && w.at < a.offset + a.duration).map(move |w| (w.text.clone(), start + w.at - a.offset - from))
    }).filter(|(_, t)| *t >= -0.02 && *t < s.duration).map(|(w, t)| (w, t.max(0.0))).collect();
    l.sort_by(|a, b| a.1.total_cmp(&b.1));
    l
}
/// How far a speaking mouth is open while a scene is on, 25 times a second of the scene's own time.
fn loud(p: &Project, s: &Scene) -> String {
    let from = scene_start(p, &s.id);
    let voices: Vec<(&Audio, f64)> = p.audio.iter().filter(|a| a.kind == "narration" && !a.muted && !a.loud.is_empty()).map(|a| (a, abs_start(p, a.scene_id.as_deref(), a.start) - from)).filter(|(a, at)| *at < s.duration && at + a.duration > 0.0).collect();
    if voices.is_empty() { return String::new() }
    let n = (s.authored * crate::speech::LOUD).ceil() as usize;
    (0..n).map(|i| {
        let t = seen_at(s, i as f64 / crate::speech::LOUD);
        voices.iter().filter(|(a, at)| t >= *at && t < at + a.duration).filter_map(|(a, at)| a.loud.as_bytes().get(((t - at + a.offset) * crate::speech::LOUD) as usize)).max().map_or('0', |b| *b as char)
    }).collect()
}
/// The same words in the scene's own time, which is what a drawing needs.
pub fn said(p: &Project, s: &Scene) -> Vec<(String, f64)> { spoken(p, s).into_iter().map(|(w, t)| (w, crate::js::trim(shown(s).0 + t * pace(s), 2))).collect() }
/// Words and moments of a scene, counted from its start on the timeline, which is what sound needs.
pub struct Moments { pub said: Vec<(String, f64)>, pub hits: Vec<(String, f64)> }
pub fn moments(p: &Project, s: &Scene) -> Moments {
    let t = |v: f64| crate::js::trim(v, 3);
    Moments { said: spoken(p, s).into_iter().map(|(w, x)| (w, t(x))).collect(), hits: s.hits.iter().map(|h| (h.text.clone(), t(seen_at(s, h.at)))).filter(|(_, x)| *x >= 0.0 && *x <= s.duration).collect() }
}
/// Sounds that can be heard, with their place in the film, trimmed to it. Preview and export both use this list.
pub fn mix_list(p: &Project) -> Vec<Clip> {
    let end = total(p);
    p.audio.iter().filter_map(|a| {
        let start = abs_start(p, a.scene_id.as_deref(), a.start);
        if a.muted || p.muted_tracks.contains(&a.kind) || start >= end || a.volume <= 0.0 { return None }
        let duration = a.duration.min(end - start).min(if a.source > 0.0 { a.source - a.offset } else { a.duration });
        if duration <= 0.02 { return None }
        Some(Clip { file: a.file.clone(), kind: a.kind.clone(), start: four(start), offset: four(a.offset), duration: four(duration), volume: a.volume, fade_in: four(a.fade_in.min(duration / 2.0)), fade_out: four(a.fade_out.min(duration / 2.0)), duck: duck(p, a) })
    }).collect()
}

/// Whether a scene asks for a shared drawing by its name.
pub fn uses(scene: &str, part: &str) -> bool { ['\'', '"', '`'].iter().any(|q| scene.contains(&format!("{q}{part}{q}"))) }
/// The same for people, whose cast entry may name another drawing.
pub fn shares(p: &Project, scene: &str, part: &str) -> bool {
    uses(scene, part) || p.direction.as_ref().and_then(|d| d.get("cast")).and_then(Value::as_object).is_some_and(|c| c.iter().any(|(who, x)| x.get("drawing").and_then(Value::as_str) == Some(part) && uses(scene, who)))
}
/// Whether a scene draws a map. The shapes of the world are a megabyte, so only films with a map carry them.
pub fn maps(scene: &str) -> bool {
    static CALL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\b(atlas|earth|relief)\s*\(").unwrap());
    CALL.is_match(scene)
}
/// Whether a scene builds a set with real light. Its renderer is only loaded for films that have one.
pub fn models(scene: &str) -> bool {
    static CALL: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\bs\.model\s*\(").unwrap());
    CALL.is_match(scene)
}
/// `?solo=scene-002` plays one scene, `?export` turns on frame marks.
pub fn page(p: &Project, sources: &IndexMap<String, String>, quality: f64) -> String {
    let style = look(&p.brief.style);
    let drawn: Vec<(usize, &Scene, &String)> = p.scenes.iter().enumerate().filter(|(_, s)| s.rev > 0).filter_map(|(i, s)| sources.get(&s.id).filter(|t| !t.is_empty()).map(|t| (i, s, t))).collect();
    let end = total(p).max(0.5);
    let cs = &p.caption_style;
    let caption_font = cs.font.as_deref().unwrap_or(&style.caption_font);
    let words = !p.hidden_tracks.iter().any(|t| t == "text");
    let pictures = !p.hidden_tracks.iter().any(|t| t == "visual");
    let layers: Vec<_> = p.layers.iter().filter(|l| !l.hidden && (if l.kind == "text" { words } else { pictures }) && l.start < end).collect();
    let order: Vec<Value> = drawn.iter().map(|(i, s, _)| {
        // The outgoing scene stays up under the incoming one while a transition plays.
        let tail = p.scenes.get(i + 1).filter(|x| x.rev > 0 && x.transition.kind != "cut" && x.transition.kind != "dip").map_or(0.0, |x| x.transition.duration.min(x.duration));
        let enter = if *i == 0 { json!({"type": "cut", "duration": 0}) } else { json!({"type": s.transition.kind, "duration": s.transition.duration.min(s.duration)}) };
        json!({"id": s.id, "start": four(scene_start(p, &s.id)), "duration": four(s.duration), "tail": four(tail), "enter": enter})
    }).collect();
    let mut used: Vec<Value> = style.fonts.iter().map(|f| json!({"family": f.family, "weight": f.weight})).collect();
    used.push(json!({"family": caption_font, "weight": num(cs.weight.unwrap_or(if cs.look == "spoken" || cs.look == "paper" { 800.0 } else { 500.0 }))}));
    used.extend(layers.iter().filter(|l| l.kind == "text").map(|l| json!({"family": l.font, "weight": num(l.weight)})));
    used.extend(drawn.iter().flat_map(|(_, s, _)| s.overrides.values()).filter_map(|o| o.get("font").and_then(Value::as_str).filter(|f| !f.is_empty()).map(|f| json!({"family": f, "weight": num(o.get("weight").and_then(Value::as_f64).unwrap_or(500.0))}))));
    let mut scenes = Map::new();
    for (_, s, _) in &drawn {
        let text: Map<String, Value> = s.overrides.iter().filter_map(|(k, o)| o.get("text").map(|t| (k.clone(), t.clone()))).collect();
        let mut one = json!({"duration": s.authored, "slot": s.duration, "fit": s.fit, "overrides": s.overrides, "text": text});
        if let Some(x) = &s.show { one["show"] = json!([x.from, x.to]) }
        let words = if s.heard.is_empty() { said(p, s) } else { s.heard.iter().map(|w| (w.text.clone(), w.at)).collect() };
        if !words.is_empty() { one["said"] = json!(words) }
        let voice = loud(p, s);
        if !voice.is_empty() { one["loud"] = json!(voice) }
        scenes.insert(s.id.clone(), one);
    }
    let shown: Vec<Value> = layers.iter().map(|l| { let mut l = (*l).clone(); l.duration = l.duration.min(end - l.start); json!(l) }).collect();
    let captions: Vec<Value> = p.captions.iter().filter(|_| words).map(|c| (c, four(abs_start(p, c.scene_id.as_deref(), c.start)))).filter(|(c, at)| !c.text.trim().is_empty() && *at < end)
        .map(|(c, at)| { let mut v = json!({"id": c.id, "text": c.text.trim(), "start": at, "duration": c.duration}); if !c.at.is_empty() { v["at"] = json!(c.at) } v }).collect();
    // Only the shared drawings that a scene asks for. A film without any gets the same page as before there were any.
    let parts: Map<String, Value> = p.parts.iter().filter(|x| drawn.iter().any(|(_, _, t)| shares(p, t, &x.id))).filter_map(|x| std::fs::read_to_string(crate::store::at(&p.id, &x.file)).ok().map(|t| (x.id.clone(), Value::from(t)))).collect();
    let map = drawn.iter().any(|(_, _, t)| maps(t));
    let set = drawn.iter().any(|(_, _, t)| models(t));
    let head = drawn.iter().any(|(_, _, t)| models(t) && t.contains(".head("));
    let paint = drawn.iter().any(|(_, _, t)| t.contains("gouache")) || p.direction.as_ref().and_then(|d| d.get("cast")).and_then(Value::as_object).is_some_and(|c| c.values().any(|x| x.get("look").and_then(Value::as_str) == Some("gouache")));
    let extra: String = [(paint, "paint"), (!parts.is_empty(), "drawn"), (map, "earth"), (map, "atlas"), (set, "model"), (set, "things"), (head, "head")].iter().filter(|x| x.0).map(|x| format!("\n<script src=\"assets/lib/{}.js\"></script>", x.1)).collect();
    let mut film = json!({
        "width": p.width, "height": p.height, "fps": p.fps, "quality": quality, "duration": four(end), "order": order, "cast": p.direction.as_ref().and_then(|d| d.get("cast").cloned()).unwrap_or(json!({})), "fonts": used, "scenes": scenes, "layers": shown,
        "captionLook": cs.look, "captionAccent": cs.accent, "captionColor": cs.color, "captions": captions, "audio": mix_list(p)
    });
    if !parts.is_empty() { film["parts"] = Value::Object(parts) }
    let part = |i: usize| f64::from(u8::from_str_radix(&cs.color[i..i + 2], 16).unwrap_or(0));
    let behind = if part(1) * 0.3 + part(3) * 0.59 + part(5) * 0.11 > 128.0 { "#141615" } else { "#f5f1e6" };
    let weight = |usual: &str| cs.weight.map_or(usual.to_string(), num);
    let caps = cs.caps.unwrap_or(style.caption_caps);
    let side = if cs.align == "center" { String::new() } else { format!(".caption p.{}{{text-align:{}{}}}", cs.look, cs.align, if cs.look == "strip" { format!(";margin-{}:8%", cs.align) } else { String::new() }) };
    let body: Vec<String> = drawn.iter().map(|(_, s, source)| { let (art, script) = split_scene(source); format!("<template data-art=\"{0}\">{art}</template>\n<script>{script}\n//# sourceURL={0}.js\n</script>", s.id) }).collect();
    let (w, h) = (num(p.width), num(p.height));
    format!(
        r##"<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<meta http-equiv="Content-Security-Policy" content="{policy}">
<style>
{faces}
html,body{{margin:0;background:#000;overflow:hidden}}
#stage{{position:relative;width:{w}px;height:{h}px;overflow:hidden;background:#000}}
.slot,.host{{position:absolute;inset:0;overflow:hidden}}
.dip{{position:absolute;inset:0;background:#000;opacity:0;z-index:150}}
.layer{{position:absolute;text-align:center;text-wrap:balance}}
.caption{{position:absolute;inset:0;z-index:300}}
.caption p{{position:absolute;left:8%;right:8%;top:{y}%;transform:translateY(-50%);margin:0;text-align:center;text-wrap:balance;font:{w5} {size}px/1.24 "{caption_font}",sans-serif;color:{colour}}}
.caption .plain,.caption .words{{text-shadow:0 0 14px {behind}cc,0 2px 4px {behind}aa}}
.caption .spoken{{left:5%;right:5%;font-weight:{w8};line-height:1.14;letter-spacing:.012em;word-spacing:.1em;{upper}-webkit-text-stroke:{stroke}px {behind};paint-order:stroke fill;{shadow}}}
.caption .strip{{width:fit-content;max-width:84%;left:0;right:0;margin:0 auto;padding:.22em .55em .28em;background:{behind};box-sizing:border-box}}
{side}
</style>
<script>window.RM_DATA={film}</script>
<script src="assets/lib/engine.js"></script>
<script src="assets/lib/kit.js"></script>
<script src="assets/lib/toon.js"></script>
<script src="assets/lib/hand.js"></script>
<script src="assets/lib/world.js"></script>
<script src="assets/lib/scrap.js"></script>
<script src="assets/lib/paper.js"></script>{extra}
</head>
<body>
<div id="stage"></div>
{body}
<script src="assets/lib/player.js"></script>
</body>
</html>
"##,
        title = esc(&p.name), policy = scene_policy(&p.id), faces = font_faces("assets/fonts/"), y = n(cs.y * 100.0), w5 = weight("500"), w8 = weight("800"), size = n(cs.size), colour = cs.color,
        upper = if caps { "text-transform:uppercase;" } else { "" }, stroke = n(cs.size * if caps { 0.2 } else { 0.16 }),
        shadow = if caps { format!("text-shadow:{}px {}px 0 {behind}", n(cs.size * 0.05), n(cs.size * 0.07)) } else { String::new() }, film = data(&film), body = body.join("\n")
    )
}
#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Word, shaped, PROJECT};
    fn film() -> Project {
        let scene = |id: &str, d: f64| json!({"id": id, "name": "S", "description": "", "duration": d, "authored": d, "rev": 1});
        let clip = |id: &str, kind: &str, scene: Value, start: f64, d: f64| json!({"id": id, "kind": kind, "name": id, "file": "audio/x.wav", "sceneId": scene, "start": start, "duration": d, "source": d});
        let mut p: Project = shaped(&PROJECT, &json!({"schema": 1, "id": "test-film", "name": "T", "brief": {"story": "A long enough story", "style": "stickman"}, "width": 1080, "height": 1920, "createdAt": 0, "updatedAt": 0,
            "scenes": [scene("scene-001", 4.0), scene("scene-002", 4.0)], "audio": [clip("v1", "narration", json!("scene-001"), 0.15, 3.0), clip("v2", "narration", json!("scene-002"), 0.15, 3.0), clip("m", "music", Value::Null, 0.0, 8.0)]})).unwrap();
        for (i, words) in [(0, [("Nobody", 0.2), ("found", 1.0)]), (1, [("Then", 0.5), ("somebody", 2.0)])] {
            p.audio[i].said = words.iter().map(|(w, t)| Word { text: w.to_string(), at: *t }).collect();
            p.audio[i].speech = vec![Span { from: 0.2, to: 1.4 }, Span { from: 1.7, to: 2.8 }];
        }
        p
    }
    #[test]
    fn music_makes_room_only_where_someone_speaks() {
        let mut p = film();
        assert!(mix_list(&p)[2].duck.is_empty(), "nobody asked for it");
        p.audio[2].dip = 0.44;
        let l = mix_list(&p);
        // Two short pauses inside the scenes are bridged. The one between the scenes is long enough to come up in.
        assert_eq!(l[2].duck, vec![(0.2, 1.0), (0.27, 0.56), (2.95, 0.56), (3.4, 1.0), (4.2, 1.0), (4.27, 0.56), (6.95, 0.56), (7.4, 1.0)]);
        assert!(l[0].duck.is_empty() && l[1].duck.is_empty());
        let a = crate::mix::arguments(&l, std::path::Path::new("/f"), 8.0, std::path::Path::new("/o.wav")).join(" ");
        assert!(a.contains("volume='1-(0.44*clip((t-(0.2))/0.07,0,1)*clip((3.4-t)/0.45,0,1)+0.44*clip((t-(4.2))/0.07,0,1)*clip((7.4-t)/0.45,0,1))':eval=frame"), "{a}");
        p.audio[0].muted = true;
        assert_eq!(mix_list(&p)[1].duck.len(), 4, "a voice nobody hears needs no room");
        p.muted_tracks = vec!["narration".into()];
        assert!(mix_list(&p)[0].duck.is_empty());
    }
    #[test]
    fn a_scene_knows_what_is_said_while_it_is_on() {
        let mut p = film();
        let l = |p: &Project| said(p, &p.scenes[1]).into_iter().map(|(w, t)| format!("{w}@{t}")).collect::<Vec<_>>().join(" ");
        assert_eq!(l(&p), "Then@0.65 somebody@2.15");
        // Drawn for four seconds and stretched to eight: the scene asks in its own time.
        p.scenes[1].duration = 8.0;
        assert_eq!(l(&p), "Then@0.33 somebody@1.08");
        p.scenes[1].duration = 4.0;
        // One voice over the whole film, cut at the front.
        p.audio[1].scene_id = None; p.audio[1].start = 4.0; p.audio[1].offset = 1.0;
        assert_eq!(l(&p), "somebody@1");
        let page = page(&p, &p.scenes.iter().map(|s| (s.id.clone(), "<div class=\"frame\"></div><script></script>".to_string())).collect(), 1.0);
        assert!(page.contains(r#""said":[["somebody",1]]"#));
    }
    #[test]
    fn only_films_with_a_set_carry_the_renderer() {
        let p = film();
        let page = |script: &str| page(&p, &p.scenes.iter().map(|s| (s.id.clone(), format!("<div class=\"frame\"></div><script>{script}</script>"))).collect(), 1.0);
        let with = page("RM.scene('x',(s)=>{ const m = s.model('.set', { light: 'day' }); m.earth({ r: 1 }) })");
        assert!(with.find("lib/atlas.js").unwrap() < with.find("lib/model.js").unwrap() && with.find("lib/model.js").unwrap() < with.find("lib/things.js").unwrap());
        assert!(!with.contains("lib/head.js") && page("const m = s.model('.set', {}); m.head({ age: 60 })").contains("lib/things.js\"></script>\n<script src=\"assets/lib/head.js"));
        for none in ["const model = 3", "remodel(2)"] { assert!(!page(none).contains("lib/model.js"), "{none}") }
        assert!(page("s.gouache('.sky')").contains("lib/paint.js") && !page("s.cut('.sky')").contains("lib/paint.js"));
    }
    #[test]
    fn only_films_with_a_map_carry_the_world() {
        let p = film();
        let page = |script: &str| page(&p, &p.scenes.iter().map(|s| (s.id.clone(), format!("<div class=\"frame\"></div><script>{script}</script>"))).collect(), 1.0);
        let with = page("RM.scene('x',(s)=>{ s.atlas('.map', { show: 'world' }) })");
        assert!(with.find("lib/paper.js").unwrap() < with.find("lib/earth.js").unwrap() && with.find("lib/earth.js").unwrap() < with.find("lib/atlas.js").unwrap());
        for none in ["[1].map((x) => x)", "const atlases = 3"] { assert!(!page(none).contains("lib/earth.js"), "{none}") }
    }
}
