//! The folder Claude works in. It holds the plan, the scenes and the reference sheets of one film, and nothing else.
use crate::checks::{Seen, inspect};
use crate::fail::{Fail, Res, no};
use crate::files::{hash, inside, log, names, read_json, remove, write, write_json};
use crate::js::trim;
use crate::media::{sound_of, sounds};
use crate::model::*;
use crate::settings::resources;
use crate::store::{self, at, project, rev_source, save_rev};
use serde_json::{Value, json};
use std::fs;
use std::path::PathBuf;

pub fn path(id: &str, rel: &str) -> PathBuf { if rel.is_empty() { at(id, "stage") } else { at(id, "stage").join(rel) } }
fn copy(from: &str, id: &str, to: &str) -> Res { fs::copy(resources(from), path(id, to)).map_err(|e| format!("{from}: {e}"))?; Ok(()) }

pub fn lay_out(id: &str) -> Res {
    let p = project(id)?;
    for d in ["scenes", "reference"] { fs::create_dir_all(path(id, d))? }
    for f in ["question.json", "attachments"] { remove(&path(id, f)) }
    copy("reference/kit.md", id, "reference/kit.md")?;
    copy(&format!("styles/{}/scene.html", p.brief.style), id, "reference/example.html")?;
    copy(&format!("styles/{}/cast.json", p.brief.style), id, "reference/example-cast.json")?;
    write_json(&path(id, "reference/sounds.json"), &sounds().iter().map(|s| json!({"id": s.id, "kind": s.kind, "name": s.name, "note": s.note, "seconds": s.duration})).collect::<Vec<_>>())?;
    if let Some(d) = &p.direction { write_json(&path(id, "creative-direction.json"), d)? }
    if !p.scenes.is_empty() { write_json(&path(id, "storyboard.json"), &board_of(&p))? }
    for f in names(&path(id, "scenes")) { if p.scene(&f).is_none() { remove(&path(id, &format!("scenes/{f}"))) } }
    for s in p.scenes.iter().filter(|s| s.rev > 0) {
        let Some(html) = rev_source(id, &s.id, s.rev) else { continue };
        write(&path(id, &format!("scenes/{}/scene.html", s.id)), html)?;
        write_json(&path(id, &format!("scenes/{}/scene.json", s.id)), &json!({"id": s.id, "duration": s.authored, "elements": s.elements}))?;
    }
    Ok(())
}
/// Captions made from the narration carry their own mark, so they can be made again when the words change.
pub fn spoken(c: &Caption) -> bool { c.id.starts_with("vo-") }
/// The film written back as a storyboard, so edits made by hand are what Claude reads.
fn board_of(p: &Project) -> Board {
    let three = |v: f64| trim(v, 3);
    Board {
        title: Some(p.name.clone()),
        music: p.audio.iter().find(|a| a.kind == "music").and_then(|m| sound_of(m).map(|s| BoardMusic { track: s.id.clone(), volume: m.volume })),
        scenes: p.scenes.iter().map(|s| {
            let here = |x: &Option<String>| x.as_deref() == Some(&s.id);
            let mut said: Vec<&Caption> = p.captions.iter().filter(|c| here(&c.scene_id) && spoken(c)).collect();
            said.sort_by(|a, b| a.start.total_cmp(&b.start));
            let mut narration = said.iter().map(|c| c.text.as_str()).collect::<Vec<_>>().join(" ");
            if narration.is_empty() { narration = p.audio.iter().find(|a| a.kind == "narration" && here(&a.scene_id)).map(|a| a.name.strip_prefix("Voice: ").unwrap_or(&a.name).to_string()).unwrap_or_default() }
            BoardScene {
                id: s.id.clone(), name: s.name.clone(), description: s.description.clone(), purpose: s.purpose.clone(), duration: three(s.duration), camera: s.camera.clone(), narration, transition: s.transition.clone(),
                sound: p.audio.iter().filter(|a| here(&a.scene_id) && a.kind == "sfx").filter_map(|a| sound_of(a).map(|x| BoardSound { sound: x.id.clone(), at: three(a.start), volume: a.volume, duration: Some(three(a.duration)) })).collect(),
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
    Some((hash(format!("{html}{meta}")), html, meta))
}
/// A scene file changed. If it works, it becomes the scene's next version. Otherwise the exact errors come back.
pub fn take_in(id: &str, scene_id: &str, html: &str, meta: &str, why: &str) -> Res<Result<String, Vec<String>>> {
    let p = project(id)?;
    let Some(scene) = p.scene(scene_id).cloned() else { return Ok(Ok(String::new())) };
    let meta: SceneFile = match serde_json::from_str::<Value>(meta).map_err(Fail::from).and_then(|v| shaped(&SCENE_FILE, &v)) {
        Ok(m) => m,
        Err(e @ Fail::Shape(_)) => return Ok(Err(vec![format!("scene.json: {e}")])),
        Err(e) => return Ok(Err(vec![e.to_string()])),
    };
    // A redrawn scene that matches its slot plays straight, with no stretching.
    let authored = if scene.rev == 0 { scene.duration } else { meta.duration };
    let trial = Scene { authored, elements: meta.elements.clone(), overrides: Default::default(), ..scene.clone() };
    let tmp = at(id, &format!("previews/{scene_id}/incoming"));
    remove(&tmp);
    let Seen { errors, warnings } = inspect(&p, &trial, html, &tmp);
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
    let lost: Vec<String> = project(id)?.scene(scene_id).map(|s| s.overrides.keys().filter(|k| !meta.elements.iter().any(|e| e.id == **k) && !html.contains(&format!("data-el=\"{k}\"")) && !html.contains(&format!("'{k}'"))).map(|k| format!("“{k}”")).collect()).unwrap_or_default();
    set(store::How::default(), &|s| { s.rev = rev; s.authored = authored; s.elements = meta.elements.clone(); s.state = if warnings.is_empty() { "ready" } else { "review" }.into(); s.problems = warnings.clone() })?;
    if !lost.is_empty() { store::studio_says(id, Some(scene_id), format!("Your own changes to {} no longer apply, because the new drawing does not have {}. The earlier version is still under Versions.", lost.join(", "), if lost.len() > 1 { "them" } else { "it" })) }
    Ok(Ok(scene.name))
}
