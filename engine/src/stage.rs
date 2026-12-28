//! The folder Claude works in. It holds the plan, the scenes, the words for the post and the reference sheets of one film, and nothing else.
use crate::checks::{Seen, inspect};
use crate::fail::{Fail, Res, no};
use crate::files::{hash, inside, log, names, read_json, remove, write, write_json};
use crate::js::trim;
use crate::model::*;
use crate::settings::resources;
use crate::sound::{self, Kind};
use crate::store::{self, at, project, rev_source, save_rev};
use crate::timing::as_seen;
use serde_json::{Value, json};
use std::fs;
use std::path::PathBuf;

/// About four seconds of speech.
pub const HOOK_WORDS: usize = 12;
/// What is said up to the first full stop.
pub fn first_sentence(line: &str) -> &str { line.split_inclusive(['.', '!', '?', '…']).find(|s| s.chars().any(char::is_alphanumeric)).unwrap_or("") }

pub fn path(id: &str, rel: &str) -> PathBuf { if rel.is_empty() { at(id, "stage") } else { at(id, "stage").join(rel) } }
fn copy(from: &str, id: &str, to: &str) -> Res { fs::copy(resources(from), path(id, to)).map_err(|e| format!("{from}: {e}"))?; Ok(()) }

pub fn lay_out(id: &str) -> Res {
    let p = project(id)?;
    for d in ["scenes", "reference"] { fs::create_dir_all(path(id, d))? }
    for f in ["question.json", "attachments"] { remove(&path(id, f)) }
    copy("reference/kit.md", id, "reference/kit.md")?;
    copy(&format!("styles/{}/scene.html", p.brief.style), id, "reference/example.html")?;
    copy(&format!("styles/{}/cast.json", p.brief.style), id, "reference/example-cast.json")?;
    for f in ["model.md", "band.md", "foley.md"] { copy(&format!("reference/{f}"), id, &format!("reference/{f}"))? }
    copy("takes/takes.json", id, "reference/takes.json")?;
    for k in [Kind::Music, Kind::Sounds] { match sound::script(id, k) { Some(t) => write(&path(id, k.file()), t)?, None => remove(&path(id, k.file())) } }
    if let Some(d) = &p.direction { write_json(&path(id, "creative-direction.json"), d)? }
    if !p.scenes.is_empty() { write_json(&path(id, "storyboard.json"), &board_of(&p))? }
    show_pictures(&p)?;
    show_parts(&p)?;
    // The cover is the person's choice, so Claude does not see it.
    match p.publish.as_ref().filter(|k| k.has_words()) { Some(k) => write_json(&path(id, "publish.json"), &Publish { cover: None, ..k.clone() })?, None => remove(&path(id, "publish.json")) }
    for f in names(&path(id, "scenes")) { if p.scene(&f).is_none() { remove(&path(id, &format!("scenes/{f}"))) } }
    for s in p.scenes.iter().filter(|s| s.rev > 0) {
        let Some(html) = rev_source(id, &s.id, s.rev) else { continue };
        write(&path(id, &format!("scenes/{}/scene.html", s.id)), html)?;
        write_json(&path(id, &format!("scenes/{}/scene.json", s.id)), &json!({"id": s.id, "duration": s.authored, "elements": s.elements}))?;
    }
    Ok(())
}
/// Puts the reference pictures where Claude can look at them.
pub fn show_pictures(p: &Project) -> Res {
    if p.pictures.is_empty() { return Ok(()) }
    fs::create_dir_all(path(&p.id, "pictures"))?;
    for f in p.pictures.iter().flat_map(|r| [Some(&r.file), r.drawing.as_ref()]).flatten() {
        if let Some(from) = inside(&at(&p.id, ""), f).filter(|x| x.exists()) { fs::copy(from, path(&p.id, &format!("pictures/{}", crate::files::base_name(f))))?; }
    }
    Ok(())
}
/// Puts the shared drawings where Claude can use and change them. A reference drawing is one from the start.
pub fn show_parts(p: &Project) -> Res {
    let dir = path(&p.id, "parts");
    fs::create_dir_all(&dir)?;
    for f in names(&dir) { if f.strip_suffix(".svg").is_none_or(|id| !p.parts.iter().any(|x| x.id == id)) { remove(&dir.join(f)) } }
    for x in &p.parts { if let Some(from) = inside(&at(&p.id, ""), &x.file).filter(|f| f.exists()) { fs::copy(from, dir.join(format!("{}.svg", x.id)))?; } }
    for r in &p.pictures {
        let to = dir.join(format!("{}.svg", r.id));
        if let Some(from) = r.drawing.as_ref().and_then(|f| inside(&at(&p.id, ""), f)).filter(|f| f.exists() && !to.exists()) { fs::copy(from, to)?; }
    }
    Ok(())
}
/// Larger drawings than this take longer to draw than they are worth.
const MAX_PART: usize = 120_000;
/// Takes in the shared drawings that lie on the stage. What cannot be used is told in words Claude can act on, by the name of the drawing.
pub fn take_parts(id: &str) -> Res<Vec<(String, String)>> {
    let p = project(id)?;
    let (mut parts, mut wrong) = (p.parts.clone(), vec![]);
    for f in names(&path(id, "parts")) {
        let Some(name) = f.strip_suffix(".svg") else { continue };
        if part_id().check(Some(&json!(name))).is_err() { wrong.push((name.to_string(), format!("parts/{f}: use small letters, numbers and dashes in the name"))); continue }
        let text = fs::read_to_string(path(id, &format!("parts/{f}")))?;
        let svg = match crate::sketch::safe_drawing(&text) { Ok(s) if s.len() <= MAX_PART => s, Ok(_) => { wrong.push((name.into(), format!("parts/{f} is too large"))); continue } Err(e) => { wrong.push((name.into(), format!("parts/{f}: {e}"))); continue } };
        let file = format!("assets/parts/{name}-{}.svg", &hash(&svg)[..10]);
        if parts.iter().any(|x| x.id == name && x.file == file) { continue }
        if parts.len() >= MAX_PARTS && !parts.iter().any(|x| x.id == name) { wrong.push((name.into(), format!("parts/{f}: a film has at most {MAX_PARTS} shared drawings"))); continue }
        write(&at(id, &file), svg)?;
        match parts.iter_mut().find(|x| x.id == name) { Some(x) => x.file = file, None => parts.push(Part { id: name.into(), file }) }
    }
    if parts != p.parts { store::change(id, store::How::default(), |p| p.parts = parts)? }
    Ok(wrong)
}
/// Captions made from the narration carry their own mark, so they can be made again when the words change.
pub fn spoken(c: &Caption) -> bool { c.id.starts_with("vo-") }
/// The film written back as a storyboard, so edits made by hand are what Claude reads.
pub fn board_of(p: &Project) -> Board {
    let three = |v: f64| trim(v, 3);
    Board {
        title: Some(p.name.clone()),
        music: None,
        scenes: p.scenes.iter().map(|s| {
            let here = |x: &Option<String>| x.as_deref() == Some(&s.id);
            let mut said: Vec<&Caption> = p.captions.iter().filter(|c| here(&c.scene_id) && spoken(c)).collect();
            said.sort_by(|a, b| a.start.total_cmp(&b.start));
            let mut narration = said.iter().map(|c| c.text.as_str()).collect::<Vec<_>>().join(" ");
            if narration.is_empty() { narration = p.audio.iter().find(|a| a.kind == "narration" && here(&a.scene_id)).map(|a| a.name.strip_prefix("Voice: ").unwrap_or(&a.name).to_string()).unwrap_or_default() }
            if narration.is_empty() { narration = s.plan.as_ref().map(|x| x.words.clone()).unwrap_or_default() }
            BoardScene {
                id: s.id.clone(), name: s.name.clone(), description: s.description.clone(), purpose: s.purpose.clone(), duration: three(s.duration), camera: s.camera.clone(), narration, transition: s.transition.clone(),
                picture: s.plan.as_ref().map(|x| x.picture.clone()).unwrap_or_default(), starts: s.plan.as_ref().map(|x| x.starts.clone()).unwrap_or_default(), ends: s.plan.as_ref().map(|x| x.ends.clone()).unwrap_or_default(), beats: s.plan.as_ref().map(|x| x.beats.clone()).unwrap_or_default(),
                sound: vec![],
                captions: p.captions.iter().filter(|c| here(&c.scene_id) && !spoken(c)).map(|c| BoardCaption { text: c.text.clone(), at: three(c.start), duration: three(c.duration) }).collect(),
            }
        }).collect(),
    }
}
/// The plan Claude wrote, or what is wrong with it in words Claude can act on.
pub fn read_plan(id: &str) -> Result<(Board, Direction), Vec<String>> {
    let mut errors = vec![];
    let mut get = |name: &str, shape: &crate::shape::Shape| -> Option<Value> {
        let v = match read_json(&path(id, name)) { Ok(v) => v, Err(e) => { errors.push(format!("{name}: {e}")); return None } };
        shape.check(Some(&v)).map_err(|i| errors.extend(i.iter().take(8).map(|x| format!("{name}: {x}")))).ok()
    };
    let board: Option<Board> = get("storyboard.json", &BOARD).and_then(|v| serde_json::from_value(v).ok());
    let direction: Option<Direction> = get("creative-direction.json", &DIRECTION).and_then(|v| serde_json::from_value(v).ok());
    if let Some(b) = &board { if b.scenes.iter().enumerate().any(|(i, s)| b.scenes[..i].iter().any(|x| x.id == s.id)) { errors.push("storyboard.json: scene ids repeat".into()) } }
    match (board, direction) { (Some(b), Some(d)) if errors.is_empty() => Ok((b, d)), _ => Err(errors) }
}
/// Every new film opens on a hook. What is missing from it, in words Claude can act on.
pub fn hook_problems(board: &Board, direction: &Direction, narrated: bool) -> Vec<String> {
    let Some(h) = direction.get("hook").and_then(|h| h.as_object()) else { return vec!["creative-direction.json: “hook” is missing. Every film opens on a hook. Load reel:hook and write one".into()] };
    let of = |k: &str| h.get(k).and_then(|v| v.as_str()).unwrap_or("").trim();
    let mut out = vec![];
    for (k, what) in [("picture", "what the very first frame shows"), ("question", "what the viewer wants to know after it")] { if of(k).is_empty() { out.push(format!("creative-direction.json: hook.{k} is empty. Write {what}")) } }
    let at = board.scenes.iter().position(|s| s.id == of("answered"));
    if board.scenes.len() > 1 && at.is_none_or(|i| i == 0) { out.push("creative-direction.json: hook.answered must be the id of a later scene, the one that pays the hook off".into()) }
    let line = of("line");
    let first = first_sentence(&line).split_whitespace().count();
    if first > HOOK_WORDS { out.push(format!("creative-direction.json: the first sentence of hook.line has {first} words. Say it in {HOOK_WORDS} or fewer")) }
    if narrated {
        let words = |s: &str| s.split(|c: char| !c.is_alphanumeric()).filter(|w| !w.is_empty()).map(str::to_lowercase).collect::<Vec<_>>();
        let said = board.scenes.first().map(|s| words(&s.narration)).unwrap_or_default();
        if line.is_empty() { out.push("creative-direction.json: hook.line is empty. This film has a voice, so the hook is also its first words".into()) }
        else if !said.starts_with(&words(line)) { out.push("storyboard.json: the narration of the first scene must begin with hook.line, word for word".into()) }
    }
    out
}
/// The plan of a new film: readable, and with a hook.
pub fn read_new_plan(id: &str) -> Result<(Board, Direction), Vec<String>> {
    let (board, direction) = read_plan(id)?;
    let narrated = project(id).map_err(|e| vec![e.to_string()])?.brief.narration;
    let mut missing = hook_problems(&board, &direction, narrated);
    if board.scenes.len() > MAX_PLANNED { missing.push(format!("storyboard.json: {} scenes are too many for a new film. Plan {MAX_PLANNED} at most", board.scenes.len())) }
    if missing.is_empty() { Ok((board, direction)) } else { Err(missing) }
}
pub fn read_publish(id: &str) -> Option<Publish> { crate::publish::tidy(&read_json(&path(id, "publish.json")).ok()?) }
pub fn read_direction(id: &str) -> Option<Direction> { shaped(&DIRECTION, &read_json(&path(id, "creative-direction.json")).ok()?).ok() }
pub fn question(id: &str) -> Option<Question> { shaped(&QUESTION, &read_json(&path(id, "question.json")).ok()?).ok() }
/// Puts attached files next to Claude's work. Only files that were attached through the app are taken.
pub fn hand_over(id: &str, files: &[String]) -> Res<Vec<String>> {
    files.iter().map(|f| {
        let Some(from) = inside(&at(id, ""), f).filter(|x| f.starts_with("assets/notes/") && x.exists()) else { return no("An attached file is missing") };
        let rel = format!("attachments/{}", crate::files::base_name(f));
        fs::create_dir_all(path(id, "attachments"))?;
        fs::copy(from, path(id, &rel))?;
        Ok(rel)
    }).collect()
}
/// What a scene's files look like now, to tell whether they changed.
pub fn mark_of(id: &str, scene: &str) -> Option<(String, String, String)> {
    let html = fs::read_to_string(path(id, &format!("scenes/{scene}/scene.html"))).ok()?;
    let meta = fs::read_to_string(path(id, &format!("scenes/{scene}/scene.json"))).ok()?;
    // A shared drawing that changed changes every scene that shows it.
    let p = project(id).ok()?;
    let shared: String = names(&path(id, "parts")).iter().filter(|f| f.strip_suffix(".svg").is_some_and(|x| crate::film::shares(&p, &html, x))).filter_map(|f| fs::read_to_string(path(id, &format!("parts/{f}"))).ok()).map(|t| hash(t)).collect();
    Some((hash(format!("{html}{meta}{shared}")), html, meta))
}
/// A scene file changed. If it works, it becomes the scene's next version. Otherwise the exact errors come back.
/// `anew` says that the scene is drawn again from nothing.
pub fn take_in(id: &str, scene_id: &str, html: &str, meta: &str, why: &str, anew: bool) -> Res<Result<String, Vec<String>>> {
    let wrong = take_parts(id)?;
    let p = project(id)?;
    let Some(scene) = p.scene(scene_id).cloned() else { return Ok(Ok(String::new())) };
    let bad: Vec<String> = wrong.into_iter().filter(|(k, _)| crate::film::shares(&p, html, k)).map(|(_, w)| w).collect();
    if !bad.is_empty() { return Ok(Err(bad)) }
    let meta: SceneFile = match serde_json::from_str::<Value>(meta).map_err(Fail::from).and_then(|v| shaped(&SCENE_FILE, &v)) {
        Ok(m) => m,
        Err(e @ Fail::Shape(_)) => return Ok(Err(vec![format!("scene.json: {e}")])),
        Err(e) => return Ok(Err(vec![e.to_string()])),
    };
    let odd = if scene.rev == 0 { crate::lint::borrowed(html) } else { vec![] };
    if !odd.is_empty() { return Ok(Err(odd)) }
    // A redrawn scene that matches its slot plays straight, with no stretching.
    let authored = if scene.rev == 0 { scene.duration } else { meta.duration };
    // A scene that was cut goes on showing the same stretch, as long as the new drawing has the length of the old one.
    // One that is drawn from nothing was drawn for just what is seen.
    let cut = scene.show.is_some() && !anew && (authored - scene.authored).abs() < 0.05;
    let trial = Scene { authored, elements: meta.elements.clone(), overrides: Default::default(), ..if cut { scene.whole() } else { Scene { show: None, heard: vec![], ..scene.clone() } } };
    let tmp = at(id, &format!("previews/{scene_id}/incoming"));
    remove(&tmp);
    let Seen { errors, warnings, hits, sights } = inspect(&p, &trial, html, &tmp);
    let set = |how: store::How, f: &dyn Fn(&mut Scene)| store::change(id, how, |p| if let Some(s) = p.scenes.iter_mut().find(|s| s.id == scene_id) { f(s) });
    if !errors.is_empty() {
        log(format!("{scene_id} has problems: {}", errors.join(" | ")));
        set(store::quiet(), &|s| { s.state = if scene.rev > 0 { "review" } else { "generating" }.into(); s.problems = errors.clone() })?;
        return Ok(Err(errors));
    }
    let rev = save_rev(id, scene_id, html, authored, &meta.elements, why)?;
    let stills = at(id, &format!("previews/{scene_id}/r{rev}"));
    remove(&stills);
    fs::rename(&tmp, &stills)?;
    if let Some(s) = project(id)?.scene(scene_id) { store::keep_cut(id, s)? }
    let lost: Vec<String> = project(id)?.scene(scene_id).map(|s| s.overrides.keys().filter(|k| !meta.elements.iter().any(|e| e.id == **k) && !html.contains(&format!("data-el=\"{k}\"")) && !html.contains(&format!("'{k}'"))).map(|k| format!("“{k}”")).collect()).unwrap_or_default();
    set(store::How::default(), &|s| { s.rev = rev; if !cut { s.plan = as_seen(s).plan; s.show = None; s.heard.clear() } s.authored = authored; s.elements = meta.elements.clone(); s.hits = hits.clone(); s.sights = sights.clone(); s.state = if warnings.is_empty() { "ready" } else { "review" }.into(); s.problems = warnings.clone() })?;
    if !lost.is_empty() { store::studio_says(id, Some(scene_id), format!("Your own changes to {} no longer apply, because the new drawing does not have {}. The earlier version is still under Versions.", lost.join(", "), if lost.len() > 1 { "them" } else { "it" })) }
    Ok(Ok(scene.name))
}

#[cfg(test)]
mod tests {
    use super::*;
    fn plan(line: &str, said: &str, answered: &str) -> (Board, Direction) {
        let scene = |id: &str, words: &str| json!({"id": id, "name": "A", "description": "B", "duration": 4, "narration": words});
        let board = shaped(&BOARD, &json!({"scenes": [scene("scene-001", said), scene("scene-002", "")]})).unwrap();
        (board, shaped(&DIRECTION, &json!({"title": "T", "logline": "L", "hook": {"kind": "missing thing", "picture": "An empty frame", "line": line, "question": "Who took it?", "answered": answered}})).unwrap())
    }
    #[test]
    fn a_film_needs_a_hook() {
        let (b, d) = plan("Nobody found me. But somebody found this.", "Nobody found me... But somebody found this! It was cold.", "scene-002");
        assert_eq!(hook_problems(&b, &d, true), Vec::<String>::new());
        let mut none = d.clone();
        none.remove("hook");
        assert!(hook_problems(&b, &none, false)[0].contains("“hook” is missing"));
        for odd in [json!("a text"), json!(null), json!({})] { let mut x = d.clone(); x.insert("hook".into(), odd); assert!(!hook_problems(&b, &x, false).is_empty()) }
    }
    #[test]
    fn a_hook_is_short_first_and_paid_off() {
        let wrong = |line: &str, said: &str, answered: &str, voice: bool| { let (b, d) = plan(line, said, answered); hook_problems(&b, &d, voice).join(" | ") };
        assert!(wrong("", "Hello", "scene-002", true).contains("hook.line is empty"));
        assert_eq!(wrong("", "", "scene-002", false), "", "a picture can do it alone");
        assert!(wrong("Nobody found me.", "It was a cold day. Nobody found me.", "scene-002", true).contains("must begin with hook.line"));
        for at in ["", "scene-001", "scene-009"] { assert!(wrong("", "", at, false).contains("hook.answered"), "{at}") }
        let long = "one two three four five six seven eight nine ten eleven twelve thirteen.";
        assert!(wrong(long, long, "scene-002", true).contains("has 13 words"));
        assert_eq!(wrong("...so. That was it, and then a few more words than twelve came after it, slowly.", "", "scene-002", false).contains("words. Say it"), false, "only the first sentence is counted");
    }
}
