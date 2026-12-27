//! The one place a film changes. Every change is checked, saved, built into the film page, and told to the window.
use crate::bus;
use crate::fail::{Fail, Res, no};
use crate::files::{self, copy_dir, inside, names, now, read_json, uid, write, write_json};
use crate::film::{origin, page};
use crate::js::{head, num, trim};
use crate::model::*;
use crate::ops::{self, Op};
use crate::settings::settings;
use crate::timing::{drawn_at, seen_at, shown as seen, total};
use indexmap::IndexMap;
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard};
use unicode_normalization::UnicodeNormalization;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Activity { pub at: f64, pub text: String, pub scene_id: Option<String>, pub tone: String }
struct Doc { project: Project, undo: Vec<Project>, redo: Vec<Project>, film: f64, busy: bool, activity: Option<Activity>, merge: Option<(String, f64)> }
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Live { pub project: Project, pub film: f64, pub can_undo: bool, pub can_redo: bool, pub busy: bool, pub activity: Option<Activity> }
#[derive(Default, Clone)]
pub struct How { pub undo: bool, pub quiet: bool, pub merge: Option<String> }
/// Saved, but the film page on screen stays as it is.
pub fn quiet() -> How { How { quiet: true, ..How::default() } }
pub fn undoable() -> How { How { undo: true, ..How::default() } }

static DOCS: LazyLock<Mutex<HashMap<String, Doc>>> = LazyLock::new(Mutex::default);
fn docs() -> MutexGuard<'static, HashMap<String, Doc>> { DOCS.lock().unwrap_or_else(|e| e.into_inner()) }

pub fn root() -> PathBuf { PathBuf::from(settings().projects_dir) }
/// Ids are checked where they come in. A wrong one here points nowhere.
pub fn dir(id: &str) -> PathBuf { if is_project_id(id) { root().join(id) } else { root().join("-") } }
pub fn at(id: &str, rel: &str) -> PathBuf { dir(id).join(rel) }
fn slug(s: &str) -> String {
    let mut out = String::new();
    for c in s.to_lowercase().nfkd() { if c.is_ascii_lowercase() || c.is_ascii_digit() { out.push(c) } else if !out.ends_with('-') { out.push('-') } }
    let t = head(out.trim_matches('-'), 32);
    let t = t.trim_end_matches('-');
    if t.is_empty() { "film".into() } else { t.into() }
}
fn read(id: &str) -> Res<Project> { Project::read(&read_json(&at(id, "project.json"))?) }
pub fn rev_source(id: &str, scene: &str, rev: u32) -> Option<String> { fs::read_to_string(at(id, &format!("history/scenes/{scene}/r{rev}.html"))).ok() }
pub fn sources(p: &Project) -> IndexMap<String, String> { p.scenes.iter().filter(|s| s.rev > 0).filter_map(|s| rev_source(&p.id, &s.id, s.rev).filter(|t| !t.is_empty()).map(|t| (s.id.clone(), t))).collect() }

fn shown(d: &Doc) -> Live { Live { project: d.project.clone(), film: d.film, can_undo: !d.undo.is_empty() && !d.busy, can_redo: !d.redo.is_empty() && !d.busy, busy: d.busy, activity: d.activity.clone() } }
fn build(p: &Project) -> Res { write(&at(&p.id, "film.html"), page(p, &sources(p), settings().preview_quality)) }
fn open<'a>(all: &'a mut HashMap<String, Doc>, id: &str) -> Res<&'a mut Doc> {
    if !is_project_id(id) { return no("Not a project") }
    if !all.contains_key(id) {
        let mut project = read(id)?;
        // Nothing can still be running after a restart. Unfinished scenes become retryable.
        if ["story", "scenes", "review", "edit"].contains(&project.work.stage.as_str()) {
            let drawn = !project.scenes.is_empty() && project.drawn();
            project.work.stage = if drawn { "done" } else { "cancelled" }.into();
            project.work.error = (!drawn).then(|| "The app closed before this film was finished.".into());
        }
        for s in project.scenes.iter_mut().filter(|s| s.state == "generating") { s.state = if s.rev > 0 { "ready" } else { "planned" }.into() }
        for n in project.notes.iter_mut().filter(|n| n.status == "queued" || n.status == "working") { n.status = "cancelled".into() }
        // What had been sent and was not done is there again, to be sent once more. A question that is still open keeps its own.
        let asked = project.work.ask.as_ref().map(|a| a.note_id.clone());
        for w in project.wishes.iter_mut().filter(|w| (w.state == "waiting" || w.state == "working") && (asked.is_none() || w.note != asked)) { *w = w.clone().written() }
        build(&project)?;
        all.insert(id.into(), Doc { project, undo: vec![], redo: vec![], film: now(), busy: false, activity: None, merge: None });
    }
    all.get_mut(id).ok_or_else(|| "Not a project".into())
}
fn commit(d: &mut Doc, next: Project, how: &How) -> Res {
    if how.undo {
        let joined = matches!((&how.merge, &d.merge), (Some(k), Some((was, at))) if k == was && now() - at < 900.0);
        if !joined { d.undo.push(d.project.clone()) }
        if d.undo.len() > 120 { d.undo.remove(0); }
        d.redo.clear();
        d.merge = how.merge.clone().map(|k| (k, now()));
    }
    let version = d.project.version + 1.0;
    d.project = Project { updated_at: now(), version, ..next };
    write_json(&at(&d.project.id, "project.json"), &d.project)?;
    build(&d.project)?;
    if !how.quiet { d.film += 1.0 }
    bus::send("project.changed", shown(d));
    Ok(())
}
pub fn live(id: &str) -> Res<Live> { open(&mut docs(), id).map(|d| shown(d)) }
pub fn project(id: &str) -> Res<Project> { open(&mut docs(), id).map(|d| d.project.clone()) }
pub fn change(id: &str, how: How, f: impl FnOnce(&mut Project)) -> Res {
    let mut all = docs();
    let d = open(&mut all, id)?;
    let mut next = d.project.clone();
    f(&mut next);
    commit(d, next, &how)
}
pub fn set_busy(id: &str, busy: bool) -> Res { let mut all = docs(); let d = open(&mut all, id)?; d.busy = busy; bus::send("project.changed", shown(d)); Ok(()) }
pub fn set_activity(id: &str, a: Option<Activity>) { if let Ok(d) = open(&mut docs(), id) { d.activity = a } }
/// A change by Claude becomes one undo step, whatever happened during it.
pub fn push_undo(id: &str, before: Project) { if let Ok(d) = open(&mut docs(), id) { d.undo.push(before); d.redo.clear(); d.merge = None } }
pub fn clear_undo(id: &str) { if let Ok(d) = open(&mut docs(), id) { d.undo.clear(); d.redo.clear() } }

fn fresh_scene(id: &str, p: &Project) -> String {
    let old: Vec<String> = names(&at(id, "history/scenes")).into_iter().filter(|f| is_scene_id(f)).collect();
    ops::next_scene_id(p.scenes.iter().map(|s| s.id.as_str()).chain(p.bin.iter().map(|b| b.scene.id.as_str())).chain(old.iter().map(String::as_str)))
}
pub fn fresh_scene_id(id: &str) -> Res<String> { Ok(fresh_scene(id, &project(id)?)) }
pub fn edit(id: &str, op: Op, live_edit: bool, merge: Option<String>) -> Res {
    let mut all = docs();
    let d = open(&mut all, id)?;
    let mut op = op;
    let scene = op.str("id").to_string();
    let history = |s: &str| at(id, &format!("history/scenes/{s}"));
    if ["scene.duplicate", "scene.cut", "scene.back"].contains(&op.kind()) { room(&d.project)? }
    match op.kind() {
        "scene.duplicate" => {
            let new = fresh_scene(id, &d.project);
            copy_scene(id, &scene, &new)?;
            op = op.with("as", new);
        }
        "scene.cut" => {
            if !ops::can_cut(&d.project, &scene, op.num("at")) { return no("There is too little left on one side to cut here") }
            let new = fresh_scene(id, &d.project);
            copy_scene(id, &scene, &new)?;
            op = op.with("as", new);
        }
        "scene.rev" if rev_source(id, &scene, op.num("rev") as u32).is_none() => return no("That version is no longer on disk"),
        "scene.delete" if d.project.scenes.len() == 1 => return no("A film needs at least one scene"),
        "scene.aside" if d.project.bin.len() >= MAX_SCENES => return no("The bin is full. Delete something in it first"),
        _ => {}
    }
    let mut next = ops::apply(&d.project, &op)?.checked()?;
    if op.kind() == "scene.rev" {
        if let Some(s) = d.project.scene(&scene) { keep_cut(id, s)? }
        let meta = read_json(&history(&scene).join(format!("r{}.json", op.num("rev"))))?;
        for s in next.scenes.iter_mut().filter(|s| s.id == scene) {
            s.elements = serde_json::from_value(meta["elements"].clone())?;
            let authored = meta["duration"].as_f64().unwrap_or(s.authored);
            // The cut of now fits every drawing of this length. Any other comes back with the cut it had.
            if s.show.is_none() || (authored - s.authored).abs() > 0.05 {
                s.show = serde_json::from_value(meta["cut"]["show"].clone()).unwrap_or_default();
                s.heard = serde_json::from_value(meta["cut"]["heard"].clone()).unwrap_or_default();
            }
            s.authored = authored;
        }
    }
    if matches!(op.kind(), "scene.cut" | "scene.trim") {
        if let Some(s) = d.project.scene(&scene).filter(|s| s.heard.is_empty()) {
            let words: Vec<Word> = crate::film::said(&d.project, s).into_iter().map(|(text, at)| Word { text, at }).collect();
            for x in next.scenes.iter_mut().filter(|x| x.show.is_some() && (x.id == scene || x.id == op.str("as"))) { x.heard = words.clone() }
        }
        for x in next.scenes.iter_mut().filter(|x| x.show.is_none()) { x.heard.clear() }
    }
    // What the person wants changed is not part of the film, so it is no step for undo.
    let aside = op.kind().starts_with("wish.");
    commit(d, next, &How { undo: !aside, quiet: live_edit || aside, merge })
}
/// A film that is full takes no other scene.
pub fn room(p: &Project) -> Res { if p.scenes.len() < MAX_SCENES { Ok(()) } else { no(format!("A film can have {MAX_SCENES} scenes at most. Put one into the bin first")) } }
/// Remembers with a version which stretch of it was shown, for the day it is wanted back.
pub fn keep_cut(id: &str, s: &Scene) -> Res {
    let f = at(id, &format!("history/scenes/{}/r{}.json", s.id, s.rev));
    if s.rev == 0 || !f.exists() { return Ok(()) }
    let mut meta = read_json(&f)?;
    meta["cut"] = json!({"show": s.show, "heard": s.heard});
    write_json(&f, &meta)
}
/// A new scene took the name of one that lies in the bin. The one in the bin gets another.
pub fn free_name(id: &str, scene: &str) -> Res {
    let p = project(id)?;
    if !p.bin.iter().any(|b| b.scene.id == scene) { return Ok(()) }
    let new = fresh_scene(id, &p);
    copy_scene(id, scene, &new)?;
    change(id, quiet(), |p| {
        for b in p.bin.iter_mut().filter(|b| b.scene.id == scene) {
            b.scene.id = new.clone();
            let front = b.scene.front.as_mut();
            let (sounds, words) = front.map_or((None, None), |f| (Some(&mut f.audio), Some(&mut f.captions)));
            for c in b.audio.iter_mut().chain(sounds.into_iter().flatten()) { c.scene_id = Some(new.clone()) }
            for c in b.captions.iter_mut().chain(words.into_iter().flatten()) { c.scene_id = Some(new.clone()) }
        }
        for w in p.wishes.iter_mut().filter(|w| w.scene_id.as_deref() == Some(scene)) { w.scene_id = Some(new.clone()) }
    })
}
/// A second scene with the drawings of the first, every version of them.
fn copy_scene(id: &str, scene: &str, new: &str) -> Res {
    let history = |s: &str| at(id, &format!("history/scenes/{s}"));
    if history(scene).exists() { copy_dir(&history(scene), &history(new), &|_| true)? }
    for f in names(&history(new)).iter().filter(|f| f.ends_with(".html")) { let f = history(new).join(f); fs::write(&f, fs::read_to_string(&f)?.replace(scene, new))? }
    let stills = at(id, &format!("previews/{scene}"));
    if stills.exists() { copy_dir(&stills, &at(id, &format!("previews/{new}")), &|_| true)? }
    Ok(())
}
/// Notes are no step for undo. They stay with the picture they are about: where the film that comes back has them, or at the same
/// moment of the same drawing.
fn notes_in(to: &Project, now: &Project) -> Vec<Wish> {
    let root = |s: &Scene| s.of.clone().unwrap_or(s.id.clone());
    now.wishes.iter().cloned().map(|mut w| {
        if let Some(was) = to.wishes.iter().find(|x| x.id == w.id) { (w.scene_id, w.t) = (was.scene_id.clone(), was.t); return w }
        let Some(s) = w.scene_id.as_deref().and_then(|k| now.scene(k)) else { return w };
        let own = drawn_at(s, w.t.unwrap_or(s.duration / 2.0));
        let sees = |x: &&Scene| { let (a, b) = seen(x); root(x) == root(s) && x.rev == s.rev && own >= a && own <= b };
        if let Some(x) = to.scene(&s.id).filter(sees).or(to.scenes.iter().find(sees)).filter(|x| x.id != s.id || x.show != s.show || x.duration != s.duration) {
            w.t = w.t.map(|_| trim(seen_at(x, own).clamp(0.0, x.duration), 4));
            w.scene_id = Some(x.id.clone());
        }
        w
    }).collect()
}
pub fn step(id: &str, back: bool) -> Res {
    let mut all = docs();
    let d = open(&mut all, id)?;
    if d.busy { return no("Wait for Claude to finish, or stop it first") }
    let Some(target) = (if back { d.undo.pop() } else { d.redo.pop() }) else { return Ok(()) };
    let was = d.project.clone();
    if back { d.redo.push(was) } else { d.undo.push(was) }
    d.merge = None;
    let next = Project { notes: d.project.notes.clone(), wishes: notes_in(&target, &d.project), work: d.project.work.clone(), ..target };
    commit(d, next, &How::default())
}

// ---- versions ------------------------------------------------------------------------
fn rev_no(f: &str, end: &str) -> Option<u32> { f.strip_prefix('r')?.strip_suffix(end)?.parse().ok() }
/// Stores a new version of a scene's files. Old versions are never overwritten.
pub fn save_rev(id: &str, scene: &str, html: &str, duration: f64, elements: &[Element], note: &str) -> Res<u32> {
    let dir = at(id, &format!("history/scenes/{scene}"));
    fs::create_dir_all(&dir)?;
    let rev = names(&dir).iter().filter_map(|f| rev_no(f, ".html")).max().unwrap_or(0) + 1;
    write_json(&dir.join(format!("r{rev}.json")), &json!({"duration": duration, "elements": elements, "at": now(), "note": note}))?;
    write(&dir.join(format!("r{rev}.html")), html)?;
    Ok(rev)
}
pub fn versions(id: &str, scene: &str) -> Value {
    let dir = at(id, &format!("history/scenes/{scene}"));
    let mut l: Vec<u32> = names(&dir).iter().filter_map(|f| rev_no(f, ".html")).filter(|r| *r > 0).collect();
    l.sort_by(|a, b| b.cmp(a));
    json!(l.iter().map(|rev| {
        let meta = read_json(&dir.join(format!("r{rev}.json"))).unwrap_or_default();
        let frame = format!("previews/{scene}/r{rev}/06.jpg");
        json!({"rev": rev, "at": meta["at"].as_f64().unwrap_or(0.0), "note": meta["note"].as_str().unwrap_or(""), "frame": at(id, &frame).exists().then_some(frame)})
    }).collect::<Vec<_>>())
}
fn is_snapshot(f: &str) -> bool { f.strip_suffix(".json").is_some_and(|n| !n.is_empty() && n.bytes().all(|b| b.is_ascii_digit())) }
fn keep_version(d: &Doc, label: &str) -> Res {
    let dir = at(&d.project.id, "history/snapshots");
    let mut t = now();
    while dir.join(format!("{}.json", num(t))).exists() { t += 1.0 }
    write_json(&dir.join(format!("{}.json", num(t))), &json!({"label": label, "project": d.project}))?;
    let all = names(&dir);
    for f in &all[..all.len().saturating_sub(60)] { files::remove(&dir.join(f)) }
    Ok(())
}
pub fn snapshot(id: &str, label: &str) -> Res { keep_version(open(&mut docs(), id)?, label) }
pub fn snapshots(id: &str) -> Value {
    let dir = at(id, "history/snapshots");
    json!(names(&dir).iter().rev().filter(|f| is_snapshot(f)).map(|f| json!({"file": f, "at": f[..f.len() - 5].parse::<f64>().unwrap_or(0.0), "label": read_json(&dir.join(f)).ok().and_then(|v| v["label"].as_str().map(String::from)).unwrap_or_default()})).collect::<Vec<_>>())
}
pub fn restore(id: &str, file: &str) -> Res {
    if !is_snapshot(file) { return no("Not a saved version") }
    let mut all = docs();
    let d = open(&mut all, id)?;
    if d.busy { return no("Wait for Claude to finish, or stop it first") }
    let p = Project::read(&read_json(&at(id, &format!("history/snapshots/{file}")))?["project"])?;
    keep_version(d, "Before going back to an earlier version")?;
    // What Claude asked is still open. Notes wait for the answer.
    let work = Gen { session: d.project.work.session.clone(), stage: if p.drawn() { "done" } else { "cancelled" }.into(), ask: d.project.work.ask.clone(), ..p.work.clone() };
    let next = Project { id: id.into(), notes: d.project.notes.clone(), wishes: notes_in(&p, &d.project), work, ..p };
    commit(d, next, &undoable())
}
pub fn add_note(id: &str, from: &str, text: impl Into<String>, scene: Option<&str>, status: &str, changes: Vec<Change>) -> Res<String> {
    put_note(id, Note { id: uid(4), at: now(), from: from.into(), text: text.into(), scene_id: scene.map(String::from), status: status.into(), changes, to: None })
}
fn put_note(id: &str, note: Note) -> Res<String> {
    let key = note.id.clone();
    change(id, quiet(), |p| { p.notes.push(note); let n = p.notes.len(); if n > 300 { p.notes.drain(..n - 300); } })?;
    Ok(key)
}
/// What became of a request.
pub fn answer_note(id: &str, to: &str, text: impl Into<String>, scene: Option<&str>, status: &str, changes: Vec<Change>) -> Res<String> {
    put_note(id, Note { id: uid(4), at: now(), from: "studio".into(), text: text.into(), scene_id: scene.map(String::from), status: status.into(), changes, to: Some(to.into()) })
}
/// A line from the studio itself.
pub fn studio_says(id: &str, scene: Option<&str>, text: impl Into<String>) { let _ = add_note(id, "studio", text, scene, "done", vec![]); }
pub fn note_status(id: &str, note: &str, status: &str) -> Res { change(id, quiet(), |p| for n in p.notes.iter_mut().filter(|n| n.id == note) { n.status = status.into() }) }

// ---- the shelf -----------------------------------------------------------------------
pub fn create(brief: Brief) -> Res<String> {
    let (width, height) = aspect(&brief.aspect);
    let all: Vec<&str> = brief.story.split_whitespace().collect();
    let words = all[..all.len().min(6)].join(" ");
    let title = brief.title.trim();
    let name = if title.is_empty() { format!("{words}{}", if all.len() > 6 { "…" } else { "" }) } else { title.into() };
    let id = format!("{}-{}", slug(if brief.title.is_empty() { &words } else { &brief.title }), uid(3));
    let t = now();
    let p = Project::read(&json!({"schema": 1, "id": id, "name": head(&name, 100), "brief": brief, "width": width, "height": height, "scenes": [], "createdAt": t, "updatedAt": t}))?;
    for d in ["stage/scenes", "audio", "assets", "previews", "history/scenes", "logs"] { fs::create_dir_all(at(&id, d))? }
    write_json(&at(&id, "project.json"), &p)?;
    Ok(id)
}
fn card(p: &Project) -> Value {
    let ready: Vec<&Scene> = p.scenes.iter().filter(|s| s.rev > 0).collect();
    // Frames spread across the whole film, so flipping a sheet runs through the story.
    let pool: Vec<String> = ready.iter().flat_map(|s| (0..12).map(|i| format!("{}/previews/{}/r{}/{:02}.jpg", origin(&format!("p-{}", p.id)), s.id, s.rev, crate::timing::still(s, i)))).collect();
    let n = pool.len().min(20);
    let frames: Vec<&String> = (0..n).map(|i| &pool[((i as f64 + 0.5) / n as f64 * pool.len() as f64) as usize]).collect();
    json!({"id": p.id, "name": p.name, "style": p.brief.style, "width": p.width, "height": p.height, "seconds": if p.scenes.is_empty() { p.brief.seconds } else { total(p) }, "scenes": p.scenes.len(), "ready": ready.len(), "createdAt": p.created_at, "updatedAt": p.updated_at, "stage": p.work.stage, "frames": frames})
}
pub fn list() -> Vec<Value> {
    let open: HashMap<String, Value> = docs().iter().map(|(k, d)| (k.clone(), card(&d.project))).collect();
    let mut l: Vec<Value> = names(&root()).into_iter().filter(|n| is_project_id(n) && dir(n).is_dir() && (at(n, "project.json").exists() || !at(n, "raw").exists())).filter_map(|n| match open.get(&n) {
        Some(c) => Some(c.clone()),
        None => read(&n).map(|p| card(&p)).map_err(|e| files::log(format!("Skipped {n}: {}", head(&e.to_string(), 200)))).ok(),
    }).collect();
    l.sort_by(|a, b| b["updatedAt"].as_f64().unwrap_or(0.0).total_cmp(&a["updatedAt"].as_f64().unwrap_or(0.0)));
    l
}
/// A film as it is now, without opening it.
pub fn peek(id: &str) -> Option<Project> { if !is_project_id(id) { return None } let open = docs().get(id).map(|d| d.project.clone()); open.or_else(|| read(id).ok()) }
/// Every film but this one. Damaged ones are left out.
pub fn others(id: &str) -> Vec<Project> {
    let open: HashMap<String, Project> = docs().iter().map(|(k, d)| (k.clone(), d.project.clone())).collect();
    names(&root()).into_iter().filter(|n| n != id && is_project_id(n) && at(n, "project.json").exists()).filter_map(|n| open.get(&n).cloned().or_else(|| read(&n).ok())).collect()
}
pub fn rename(id: &str, name: &str) -> Res { change(id, How { undo: true, quiet: true, merge: None }, |p| { let n = head(name.trim(), 100); if !n.is_empty() { p.name = n } }) }
pub fn duplicate(id: &str) -> Res<String> {
    let p = project(id)?;
    let new = format!("{}-{}", slug(&p.name), uid(3));
    let logs = dir(id).join("logs");
    copy_dir(&dir(id), &dir(&new), &|f| !f.starts_with(&logs) || f == logs)?;
    let t = now();
    write_json(&at(&new, "project.json"), &Project { id: new.clone(), name: head(&format!("{} copy", p.name), 100), created_at: t, updated_at: t, work: Gen { session: None, ..p.work.clone() }, ..p })?;
    Ok(new)
}
pub fn delete(id: &str) -> Res {
    let mut all = docs();
    if all.get(id).is_some_and(|d| d.busy) { return no("Stop the running work before deleting this film") }
    if !is_project_id(id) { return no("Not a project") }
    all.remove(id);
    if dir(id).exists() { fs::remove_dir_all(dir(id))? }
    Ok(())
}
/// Copies a project folder in. Links are refused, and only the parts a project needs come along.
pub fn import(from: &Path) -> Res<String> {
    let p = Project::read(&read_json(&from.join("project.json"))?)?;
    fn walk(d: &Path, depth: u32) -> Res {
        for e in fs::read_dir(d)?.flatten() {
            let kind = e.file_type()?;
            if kind.is_symlink() { return no("This folder contains links to other places, so it was not imported") }
            if kind.is_dir() && depth < 6 { walk(&e.path(), depth + 1)? }
        }
        Ok(())
    }
    walk(from, 0)?;
    for s in p.scenes.iter().filter(|s| s.rev > 0) { if !from.join(format!("history/scenes/{}/r{}.html", s.id, s.rev)).exists() { return no(format!("Scene “{}” is missing its files", s.name)) } }
    if p.audio.iter().map(|a| &a.file).chain(p.layers.iter().filter_map(|l| l.file.as_ref())).any(|f| inside(from, f).is_none()) { return no("A file reference points outside the project") }
    let new = format!("{}-{}", slug(&p.name), uid(3));
    for part in ["stage", "audio", "assets", "previews", "history", "raw"] { if from.join(part).exists() { copy_dir(&from.join(part), &at(&new, part), &|_| true)? } }
    for part in ["stage/scenes", "logs"] { fs::create_dir_all(at(&new, part))? }
    write_json(&at(&new, "project.json"), &Project { id: new.clone(), updated_at: now(), work: Gen { session: None, ..p.work.clone() }, ..p })?;
    Ok(new)
}
/// Films that are now somewhere else are read again from there. Without a list: all of them.
pub fn forget(ids: Option<&[String]>) { let mut all = docs(); match ids { Some(l) => for i in l { all.remove(i); }, None => all.clear() } }
pub fn is_busy() -> bool { docs().values().any(|d| d.busy) }
/// The words for a broken project file, instead of a list of fields.
pub fn plainly(e: &Fail) -> String { if let Fail::Shape(_) = e { "This project file is damaged or from another version".into() } else { e.to_string() } }
