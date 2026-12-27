//! Everything the window may ask for. Each request is checked against its shape before anything happens.
//! No request takes a command, and folders can only be chosen in the system's own window.
use crate::bus;
use crate::checks;
use crate::claude;
use crate::encoder::{self, Encoder};
use crate::exporter as X;
use crate::fail::{Res, no};
use crate::files::{self, base_name, inside, log, remove, size_of, text};
use crate::js::{fixed, head, round};
use crate::media as M;
use crate::mix::out_size;
use crate::model::*;
use crate::ops::{OP, Op};
use crate::production as P;
use crate::results;
use crate::settings::{self as S, settings, user_dir};
use crate::study;
use crate::shape::{Shape, Shape::*, list, maybe, obj, one, or_null, part, text as words};
use crate::storage;
use crate::store::{self, at};
use crate::timing::{anchor, total};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

/// What only the system around the engine can do: its windows, its file dialogs, its other programs.
pub trait Desk: Send + Sync {
    fn full_screen(&self, on: bool);
    /// What the buttons of the window do when the app draws them itself: drag, minimize, maximize, close.
    fn window(&self, what: &str);
    /// Whether the app draws the title bar itself, and which buttons this computer puts on which side of it.
    fn frame(&self) -> (bool, String);
    /// Light, dark or like the computer was chosen anew. The page changes by itself, and this is for everything around it.
    fn colours(&self);
    fn version(&self) -> String;
    fn locked(&self) -> bool;
    fn pick_files(&self, name: &str, ext: &[&str], many: bool) -> Vec<PathBuf>;
    fn pick_folder(&self, at: &Path, title: Option<&str>) -> Option<PathBuf>;
    fn open(&self, p: &Path) -> Res;
    fn reveal(&self, p: &Path);
    fn browse(&self, url: &str);
}
const KINDS: &[&str] = &["music", "sfx", "narration", "image"];
static SHAPES: LazyLock<HashMap<&'static str, Option<Shape>>> = LazyLock::new(|| {
    let pid = || crate::shape::like(usize::MAX, PROJECT_ID);
    let with = |mut f: Vec<(&'static str, Shape)>| { f.insert(0, ("id", pid())); Some(obj(f)) };
    let id = || Some(obj(vec![("id", pid())]));
    let item = || words(60);
    let seconds = || Num(0.0, 3600.0);
    let what = || ("what", one(&["projectsDir", "exportDir"]));
    let act = || By("kind", vec![
        ("direct", obj(vec![("kind", words(20)), ("sceneId", or_null(scene_id())), ("element", maybe(or_null(item()))), ("text", Text(1, 4000)), ("files", maybe(list(crate::shape::like(240, r"\Aassets/notes/[^/\\]+\z"), 0, 6)))])),
        ("answer", obj(vec![("kind", words(20)), ("text", Text(1, 1000))])),
        ("send", obj(vec![("kind", words(20)), ("ids", list(words(40), 1, 300))])), ("say", obj(vec![("kind", words(20)), ("sceneId", scene_id()), ("text", words(1200))])),
        ("regenerate", obj(vec![("kind", words(20)), ("sceneId", scene_id())])),
        ("add", obj(vec![("kind", words(20)), ("after", or_null(scene_id())), ("text", Text(1, 1200)), ("seconds", Num(1.0, 60.0))])),
        ("publish", obj(vec![("kind", words(20))])), ("fit", obj(vec![("kind", words(20))])), ("score", obj(vec![("kind", words(20)), ("what", one(&["music", "sounds"])), ("text", crate::shape::text(1000))])), ("resume", obj(vec![("kind", words(20))])),
    ]);
    let options = || obj(vec![("height", Of(&[720.0, 1080.0])), ("fps", Of(FPS)), ("quality", one(&["draft", "good", "best"])), ("shape", one(&["film", "9:16", "4:5", "1:1", "16:9"])), ("sound", Bool), ("kit", crate::shape::otherwise(Bool, json!(false))), ("dir", Text(1, 500)), ("name", Text(1, 120))]);
    HashMap::from([
        ("window.full", Some(obj(vec![("on", Bool)]))), ("window.frame", Some(obj(vec![("act", one(&["drag", "minimize", "maximize", "close"]))]))), ("app.info", None), ("app.diagnostics", Some(obj(vec![("projectId", maybe(pid()))]))),
        ("settings.get", None), ("settings.set", Some(S::patch_shape())), ("settings.reset", None), ("settings.pick", Some(obj(vec![("what", one(&["claudePath"]))]))),
        ("storage.places", None), ("storage.choose", Some(obj(vec![what(), ("usual", maybe(Bool))]))), ("storage.use", Some(obj(vec![what(), ("dir", Text(1, 500)), ("bring", Bool)]))), ("storage.stop", None), ("storage.open", Some(obj(vec![what()]))), ("storage.usage", None), ("storage.clean", None), ("storage.raw", None), ("storage.clearRaw", Some(obj(vec![("ids", list(pid(), 1, 500))]))),
        ("claude.check", None), ("claude.login", None), ("claude.test", None), ("claude.ideas", Some(obj(vec![("style", item()), ("seconds", Num(crate::model::MIN_SECONDS, crate::model::MAX_SECONDS)), ("wish", crate::shape::text(8000))]))),
        ("claude.study", Some(obj(vec![("brief", brief(Some(crate::looks::on_offer()))), ("web", Bool)]))), ("claude.unstudy", None), ("app.source", Some(obj(vec![("url", words(500))]))),
        ("projects.list", None), ("projects.create", Some(brief(Some(crate::looks::on_offer())))), ("projects.open", id()), ("projects.rename", with(vec![("name", Text(1, 100))])), ("projects.duplicate", id()), ("projects.delete", id()), ("projects.import", None), ("projects.reveal", id()),
        ("project.op", with(vec![("op", Any), ("live", maybe(Bool)), ("merge", maybe(words(80)))])), ("project.undo", id()), ("project.redo", id()), ("project.act", with(vec![("action", act())])), ("project.stop", id()), ("project.dismiss", id()), ("project.attach", id()),
        ("project.snapshot", with(vec![("label", Text(1, 120))])), ("project.versions", with(vec![("sceneId", scene_id())])), ("project.snapshots", id()), ("project.restore", with(vec![("file", crate::shape::like(40, r"\A\d+\.json\z"))])),
        ("audio.import", with(vec![("kind", one(AUDIO_KINDS)), ("at", seconds())])), ("audio.use", with(vec![("item", item()), ("at", seconds())])), ("audio.peaks", with(vec![("file", words(240))])), ("audio.speak", with(vec![("text", Text(1, 3000)), ("at", seconds())])),
        ("audio.treat", with(vec![("clip", item()), ("patch", obj(part(vec![("speed", Num(0.5, 2.0)), ("level", Bool), ("clean", Bool)])))])), ("layer.image", with(vec![("at", seconds()), ("item", maybe(item()))])),
        ("library.list", None), ("library.import", Some(obj(vec![("kind", one(KINDS))]))), ("library.delete", Some(obj(vec![("item", item())]))), ("library.saveScene", with(vec![("sceneId", scene_id())])), ("library.useScene", with(vec![("item", item())])),
        ("results.list", None), ("results.save", Some(obj(vec![("id", words(64)), ("patch", results::patch())]))), ("results.forget", Some(obj(vec![("id", words(64))]))),
        ("export.start", with(vec![("options", options())])), ("export.cancel", None), ("export.reveal", None), ("export.play", None), ("export.pickDir", Some(obj(vec![("dir", words(500))]))), ("export.encoder", with(vec![("options", options())])), ("export.kit", id()),
    ])
});
/// Requests that can take a while. They must not hold up the quick ones, which keep their order.
pub fn is_slow(name: &str) -> bool {
    ["claude.", "storage.", "library."].iter().any(|p| name.starts_with(p) && name != "storage.stop") || matches!(name, "app.diagnostics" | "settings.pick" | "projects.list" | "results.list" | "projects.import" | "projects.duplicate" | "project.attach" | "audio.import" | "audio.use" | "audio.peaks" | "audio.treat" | "audio.speak" | "layer.image" | "export.pickDir" | "export.encoder" | "export.kit")
}
/// Folders an export may go to: the usual one, and those picked in the system's own window.
static PICKED: Mutex<Vec<String>> = Mutex::new(Vec::new());
fn may_export_to(dir: &str) -> bool { dir == settings().export_dir || PICKED.lock().unwrap_or_else(|e| e.into_inner()).iter().any(|d| d == dir) }

fn background(f: impl FnOnce() -> Res + Send + 'static) { std::thread::spawn(move || if let Err(e) = f() { log(e.to_string()); bus::toast(store::plainly(&e), true) }); }
fn told(s: claude::Status) -> Value { bus::send("claude.status", &s); json!(s) }
/// What the app can make again. Raw material is never that, whatever its files are called.
fn is_cache(root: &Path, f: &Path) -> bool {
    if f.strip_prefix(root).is_ok_and(|r| r.components().nth(1).is_some_and(|c| c.as_os_str() == "raw")) { return false }
    let t = text(f).replace('\\', "/");
    let name = base_name(&t);
    (t.contains("/logs/") && name.ends_with(".jsonl")) || (t.contains("/previews/") && name.starts_with("peaks-")) || t.contains("/incoming/") || matches!(name.as_str(), "film-check.html" | "film-export.html") || t.contains("/stage/review/")
}
fn sweep(root: &Path, dir: &Path) { for n in files::names(dir) { let f = dir.join(n); let Ok(m) = std::fs::symlink_metadata(&f) else { continue }; if m.is_dir() { sweep(root, &f) } else if m.is_file() && is_cache(root, &f) { remove(&f) } } }
fn reachable() -> Res { match storage::trouble("projectsDir") { Some(why) => no(format!("Your films folder is not there. {why}")), None => Ok(()) } }
fn add_clip(id: &str, a: &Audio) -> Res { store::edit(id, Op::read(&json!({"type": "audio.add", "clip": a}))?, false, None) }
fn placed(id: &str, a: Audio, at: f64, follow: bool) -> Res { let (scene_id, start) = anchor(&store::project(id)?, at, follow); add_clip(id, &Audio { scene_id, start, ..a }) }
/// Small frames can be missing in imported or cleaned projects. They are drawn again, quietly.
static REFILLING: Mutex<()> = Mutex::new(());
fn refill(id: &str) -> Res {
    let _one = REFILLING.lock().unwrap_or_else(|e| e.into_inner());
    for s in store::project(id)?.scenes.iter().filter(|s| s.rev > 0) {
        if P::is_running(id) { return Ok(()) }
        let dir = at(id, &format!("previews/{}/r{}", s.id, s.rev));
        if dir.join("11.jpg").exists() { continue }
        // The small frames cover the whole drawing, also when the scene shows only a stretch of it.
        if let (Some(html), Ok(p)) = (store::rev_source(id, &s.id, s.rev), store::project(id)) { checks::inspect(&p, &s.whole(), &html, &dir); }
    }
    Ok(())
}
/// A saved scene joins the end of a film and is checked like any other scene.
fn insert_scene(id: &str, item: &str) -> Res {
    let saved = M::saved_scene(item)?;
    let p = store::project(id)?;
    store::room(&p)?;
    let new = store::fresh_scene_id(id)?;
    let html = saved.html.replace(saved.meta["id"].as_str().unwrap_or("scene-000"), &new);
    let said = saved.meta["description"].as_str().filter(|d| !d.is_empty()).unwrap_or(&saved.name).to_string();
    let scene = Scene { state: "ready".into(), elements: serde_json::from_value(saved.meta["elements"].clone())?, ..Scene::planned(new.clone(), saved.name, said, saved.meta["duration"].as_f64().unwrap_or(3.0)) };
    let mut direction = p.direction.clone().unwrap_or_else(|| json!({"title": p.name, "logline": "", "tone": "", "palette": {}, "environment": "", "motion": "", "sound": "", "cast": {}}).as_object().cloned().unwrap_or_default());
    let mut cast = saved.cast.as_object().cloned().unwrap_or_default();
    if let Some(own) = direction.get("cast").and_then(Value::as_object) { cast.extend(own.clone()) }
    direction.insert("cast".into(), cast.into());
    let seen = checks::inspect(&Project { direction: Some(direction.clone()), ..p }, &scene, &html, &at(id, &format!("previews/{new}/r1")));
    if let Some(e) = seen.errors.first() { remove(&at(id, &format!("previews/{new}"))); return no(format!("That scene does not work here: {e}")) }
    let rev = store::save_rev(id, &new, &html, scene.authored, &scene.elements, "From the library")?;
    store::change(id, store::undoable(), |p| { p.direction = Some(direction); p.scenes.push(Scene { rev, state: if seen.warnings.is_empty() { "ready" } else { "review" }.into(), problems: seen.warnings, ..scene }) })
}
fn diagnostics(desk: &dyn Desk, film: Option<&str>) -> Res<Value> {
    let c = claude::check();
    let enc = X::encoder_version();
    let dir = storage::now_at("projectsDir");
    let free = files::free_at(&dir).map(|f| f / 1e9);
    let mut rows = vec![
        json!({"name": "Claude Code", "ok": c.state == "ready", "value": c.version.as_ref().map_or(c.detail.clone(), |v| format!("{v}, {}", c.detail))}),
        json!({"name": "Video encoder", "ok": enc.is_ok(), "value": enc.map_or_else(|e| e, |v| { let e = encoder_here("good", (1080.0, 1920.0), 30.0); format!("{}, {v}", if e.is_chip() { capital(&e.place) } else { "Processor. No video chip answered, so exports take longer".into() }) })}),
        json!({"name": "Protected preview", "ok": desk.locked(), "value": if desk.locked() { "On" } else { "The system lock is off for this run" }}),
        json!({"name": "Free disk space", "ok": free.is_none_or(|f| f > 2.0), "value": free.map_or("unknown".into(), |f| format!("{} GB", fixed(f, 1)))}),
    ];
    if let Some(id) = film {
        let p = store::project(id)?;
        let bad: Vec<String> = p.scenes.iter().filter(|s| !s.problems.is_empty()).map(|s| format!("{}: {}", s.name, s.problems.join(". "))).collect();
        rows.push(json!({"name": "Scenes with problems", "ok": bad.is_empty(), "value": if bad.is_empty() { "none".into() } else { bad.join(" / ") }}));
    }
    Ok(json!({"rows": rows, "log": files::log_lines(200)}))
}

/// The encoder that an export would use now.
fn encoder_here(quality: &str, size: (f64, f64), fps: f64) -> Encoder {
    let mut all = encoder::here(quality, size, fps);
    all.swap_remove(encoder::pick(&all, 0, size, fps))
}
fn capital(s: &str) -> String { s[..1].to_uppercase() + &s[1..] }

/// Checks a request and does it.
pub fn call(desk: &dyn Desk, name: &str, payload: Option<Value>) -> Res<Value> {
    let Some(shape) = SHAPES.get(name) else { return no("Unknown request") };
    let a = match shape {
        None => Value::Null,
        Some(s) => match s.check(payload.as_ref()) { Ok(v) => v, Err(i) => return no(i.first().map_or("That request was not valid".into(), |i| i.message.clone())) },
    };
    if storage::is_moving() && ["project.", "projects.", "audio.", "layer.", "export."].iter().any(|p| name.starts_with(p)) { return no("Your films are being moved. Wait until that is done.") }
    let s = |k: &str| a[k].as_str().unwrap_or("");
    let n = |k: &str| a[k].as_f64().unwrap_or(0.0);
    let id = s("id");
    let done = |r: Res| r.map(|_| Value::Null);
    match name {
        "window.full" => { desk.full_screen(a["on"] == true); Ok(Value::Null) }
        "window.frame" => { desk.window(s("act")); Ok(Value::Null) }
        "app.info" => { let (own, buttons) = desk.frame(); Ok(json!({"version": desk.version(), "styles": crate::looks::on_offer(), "ownFrame": own, "buttons": buttons})) }
        "app.diagnostics" => diagnostics(desk, a["projectId"].as_str()),
        "settings.get" => Ok(json!(settings())),
        "settings.set" | "settings.reset" => {
            let was = S::settings().theme;
            let s = if name == "settings.reset" { S::reset()? } else { S::save(a.as_object().unwrap_or(&Default::default()))? };
            if s.theme != was { desk.colours() }
            Ok(json!(s))
        }
        "settings.pick" => {
            let Some(f) = desk.pick_files("Claude Code", &[], false).into_iter().next() else { return Ok(json!(settings())) };
            let s = S::save_one("claudePath", text(&f))?;
            background(|| { told(claude::check()); Ok(()) });
            Ok(json!(s))
        }
        "storage.places" => Ok(json!({"projectsDir": storage::place("projectsDir"), "exportDir": storage::place("exportDir")})),
        "storage.choose" => {
            let what = s("what");
            let title = if what == "exportDir" { "Choose where exported videos are saved" } else { "Choose where your films are kept" };
            let usual = S::usual();
            let got = if a["usual"] == true { Some(PathBuf::from(if what == "exportDir" { usual.export_dir } else { usual.projects_dir })) } else { desk.pick_folder(&storage::now_at(what), Some(title)) };
            got.map_or(Ok(Value::Null), |g| storage::offer(what, &g))
        }
        "storage.use" => {
            let films = s("what") == "projectsDir";
            if films && (store::is_busy() || X::is_exporting()) { return no("Wait until the current work is finished, then change the folder") }
            // A still that is being drawn is finished first, so nothing is written into the old folder behind the move.
            let _quiet = films.then(|| REFILLING.lock().unwrap_or_else(|e| e.into_inner()));
            if films { checks::close() }
            storage::switch(s("what"), s("dir"), a["bring"] == true)
        }
        "storage.stop" => { storage::stop_moving(); Ok(Value::Null) }
        "storage.open" => { if let Some(why) = storage::trouble(s("what")) { return no(why) } let d = storage::now_at(s("what")); std::fs::create_dir_all(&d)?; done(desk.open(&d)) }
        "storage.usage" => { let d = storage::now_at("projectsDir"); let caches = size_of(&d, &|f| is_cache(&d, f)); let raw: f64 = storage::raw().iter().filter_map(|r| r["bytes"].as_f64()).sum(); Ok(json!({"projects": size_of(&d, &|_| true) - caches - raw, "raw": raw, "caches": caches, "exports": size_of(&storage::now_at("exportDir"), &|_| true)})) }
        "storage.clean" => { if store::is_busy() || X::is_exporting() { return no("Wait until the current work is finished") } let d = storage::now_at("projectsDir"); let freed = size_of(&d, &|f| is_cache(&d, f)); sweep(&d, &d); Ok(json!({"freed": freed})) }
        "storage.raw" => Ok(json!(storage::raw())),
        "storage.clearRaw" => { if store::is_busy() || X::is_exporting() { return no("Wait until the current work is finished") } let ids: Vec<String> = serde_json::from_value(a["ids"].clone())?; Ok(json!({"freed": storage::clear_raw(&ids)?})) }
        "claude.check" => Ok(told(claude::check())),
        "claude.test" => Ok(told(claude::test())),
        "claude.ideas" => Ok(json!(crate::ideas::think(s("style"), a["seconds"].as_f64().unwrap_or(30.0), s("wish"))?)),
        "claude.study" => Ok(json!(study::study(&serde_json::from_value(a["brief"].clone())?, a["web"] == true)?)),
        "claude.unstudy" => { study::stop(); Ok(Value::Null) }
        // A page Claude found for a fact. It opens in the browser of the person, never in here.
        "app.source" => { if !study::is_page(s("url")) { return no("That is not a page that can be opened") } desk.browse(s("url")); Ok(Value::Null) }
        "claude.login" => { let r = claude::login()?; if let Some(u) = r["url"].as_str().filter(|u| claude::is_sign_in(u)) { desk.browse(u) } Ok(r) }
        "projects.list" => Ok(json!(store::list())),
        "projects.create" => { reachable()?; let id = store::create(serde_json::from_value(a.clone())?)?; let k = id.clone(); background(move || { let r = P::produce(&k); P::go_on(&k); r }); Ok(json!({"id": id})) }
        "projects.open" => { let l = store::live(id)?; let k = id.to_string(); background(move || refill(&k)); Ok(json!(l)) }
        "projects.rename" => done(store::rename(id, s("name"))),
        "projects.duplicate" => Ok(json!({"id": store::duplicate(id)?})),
        "projects.delete" => { if X::is_exporting() && X::last().is_some_and(|x| x.project_id == id) { return no("Stop the export before deleting this film") } results::keep(id); done(store::delete(id)) }
        "projects.import" => { reachable()?; match desk.pick_folder(&dirs::home_dir().unwrap_or_default(), None) { Some(d) => Ok(json!({"id": store::import(&d)?})), None => Ok(Value::Null) } }
        "projects.reveal" => { let _ = desk.open(&store::dir(id)); Ok(Value::Null) }
        "project.op" => {
            let op = match OP.check(Some(&a["op"])) { Ok(v) => Op::read(&v)?, Err(i) => return no(i.first().map_or("That request was not valid".into(), |i| i.message.clone())) };
            if P::is_running(id) && !["audio.patch", "track.mute", "track.hide", "caption.style", "project.patch", "wish.add", "wish.patch", "wish.delete"].contains(&op.kind()) { return no("Claude is changing this film. Your edit was not applied. Wait a moment, or stop Claude first.") }
            done(store::edit(id, op, a["live"] == true, a["merge"].as_str().map(String::from)))
        }
        "project.undo" => done(store::step(id, true)),
        "project.redo" => done(store::step(id, false)),
        "project.act" => {
            let (k, act) = (id.to_string(), serde_json::from_value::<P::Action>(a["action"].clone())?);
            // Notes can always be handed over. They wait until it is their turn.
            if P::is_running(id) && !matches!(act, P::Action::Send { .. }) { return no("Claude is still working on this film. Wait for it to finish, or stop it.") }
            background(move || { let r = P::act(&k, act); P::go_on(&k); r });
            Ok(Value::Null)
        }
        "project.stop" => { P::stop(id); Ok(Value::Null) }
        "project.dismiss" => { P::dismiss(id)?; let k = id.to_string(); background(move || { P::go_on(&k); Ok(()) }); Ok(Value::Null) }
        "project.attach" => { let ext: Vec<&str> = M::IMAGE_EXT.iter().chain(M::NOTE_EXT).copied().collect(); desk.pick_files("Pictures and notes", &ext, true).iter().take(6).map(|f| M::attach(id, f)).collect::<Res<Vec<_>>>().map(Value::Array) }
        "project.snapshot" => done(store::snapshot(id, s("label"))),
        "project.versions" => Ok(store::versions(id, s("sceneId"))),
        "project.snapshots" => Ok(store::snapshots(id)),
        "project.restore" => done(store::restore(id, s("file"))),
        "audio.import" => {
            let ext: Vec<&str> = M::AUDIO_EXT.iter().chain(&["mp4", "mov", "webm"]).copied().collect();
            let (mut t, kind) = (n("at"), s("kind"));
            let l = desk.pick_files("Sound", &ext, true);
            for f in &l { let x = M::import_audio(id, f, kind)?; let c = if kind == "narration" { M::voice(id, &x.name, &x.file, x.duration, "").0 } else { let mut c = M::clip(kind, &x.name, &x.file, x.duration); if kind == "music" { crate::sound::balance(&store::project(id)?, &mut c) } c }; placed(id, c, t, kind != "music")?; t += x.duration }
            Ok(json!({"added": l.len()}))
        }
        "audio.use" => {
            let x = M::take_sound(id, s("item"))?;
            let left = total(&store::project(id)?) - n("at");
            let music = x.kind == "music";
            let mut c = M::clip(&x.kind, &x.name, &x.file, x.duration);
            if music { crate::sound::balance(&store::project(id)?, &mut c) }
            placed(id, Audio { duration: if music && left > 1.0 { x.duration.min(left) } else { x.duration }, volume: if music { c.volume } else { 0.8 }, fade_out: if music { 1.5 } else { 0.0 }, ..c }, n("at"), !music).map(|_| Value::Null)
        }
        "audio.peaks" => { let Some(f) = inside(&at(id, ""), s("file")).filter(|f| s("file").starts_with("audio/") && f.exists()) else { return no("That sound is missing from the project") }; M::peaks(&f, &at(id, "previews")) }
        "audio.treat" => {
            if P::is_running(id) { return no("Claude is changing this film. Wait a moment, or stop Claude first.") }
            let Some(c) = store::project(id)?.audio.into_iter().find(|x| x.id == s("clip")) else { return no("That sound is no longer in the film") };
            let t = M::treat(id, &c, &a["patch"])?;
            done(store::change(id, store::undoable(), |p| for x in p.audio.iter_mut().filter(|x| x.id == c.id) { *x = Audio { scene_id: x.scene_id.clone(), start: x.start, volume: x.volume, name: x.name.clone(), ..t.clone() } }))
        }
        "audio.speak" => { let (file, d) = M::speak(id, s("text"))?; placed(id, M::voice(id, &head(&format!("Voice: {}", s("text")), 80), &file, d, s("text")).0, n("at"), true).map(|_| Value::Null) }
        "layer.image" => {
            let own = a["item"].as_str().and_then(|k| M::saved().into_iter().find(|x| x.id == k && x.kind == "image"));
            let l = own.as_ref().map_or_else(|| desk.pick_files("Pictures", M::IMAGE_EXT, true), |o| vec![user_dir("library").join(&o.file)]);
            let p = store::project(id)?;
            let end = total(&p);
            for f in &l {
                let (file, title) = M::import_image(id, f)?;
                let layer = json!({"id": files::uid(5), "kind": "image", "name": own.as_ref().map_or(title, |o| o.name.clone()), "file": file, "start": n("at").min((end - 1.0).max(0.0)), "duration": (end - n("at")).clamp(1.0, 4.0), "x": p.width / 2.0, "y": p.height / 2.0, "width": round(p.width * 0.5)});
                store::edit(id, Op::read(&json!({"type": "layer.add", "layer": layer}))?, false, None)?;
            }
            Ok(json!({"added": l.len()}))
        }
        "results.list" => Ok(json!(results::report()?)),
        "results.save" => Ok(json!({"id": results::save(id, &a["patch"])?})),
        "results.forget" => done(results::forget(id)),
        "library.list" => Ok(json!(M::library())),
        "library.import" => { let k = s("kind"); let l = if k == "image" { desk.pick_files("Pictures", M::IMAGE_EXT, true) } else { desk.pick_files("Sound", M::AUDIO_EXT, true) }; for f in &l { M::add_to_library(k, f)? } Ok(json!({"added": l.len()})) }
        "library.delete" => done(M::remove_from_library(s("item"))),
        "library.saveScene" => {
            let p = store::project(id)?;
            let Some((x, html)) = p.scene(s("sceneId")).and_then(|x| store::rev_source(id, &x.id, x.rev).map(|h| (x.clone(), h))) else { return no("Draw this scene before saving it") };
            let frame = Some(at(id, &format!("previews/{}/r{}/06.jpg", x.id, x.rev))).filter(|f| f.exists());
            let cast = p.direction.as_ref().and_then(|d| d.get("cast").cloned()).unwrap_or(json!({}));
            done(M::save_scene(&x.name, x.duration, &p.brief.style, &html, &json!({"id": x.id, "duration": x.authored, "elements": x.elements, "description": x.description}), &cast, frame))
        }
        "library.useScene" => done(insert_scene(id, s("item"))),
        "export.start" => {
            let o: X::Options = serde_json::from_value(a["options"].clone())?;
            if !may_export_to(&o.dir) { return no("Choose the folder again before exporting") }
            if P::is_running(id) { return no("Claude is still working on this film. Export when it is done.") }
            if o.dir == settings().export_dir { if let Some(why) = storage::trouble("exportDir") { return no(why) } }
            let p = X::begin(id, &o)?;
            std::thread::spawn(move || X::export(p, o));
            Ok(Value::Null)
        }
        "export.encoder" => {
            let (p, o) = (store::project(id)?, serde_json::from_value::<X::Options>(a["options"].clone())?);
            let e = encoder_here(&o.quality, out_size(p.width, p.height, o.height, &o.shape), o.fps);
            Ok(json!({"place": capital(&e.place), "chip": e.is_chip()}))
        }
        "export.kit" => { let files = X::refresh_kit(id)?; Ok(json!({"label": crate::publish::label(&store::project(id)?), "files": files})) }
        "export.cancel" => { X::cancel(); Ok(Value::Null) }
        "export.reveal" | "export.play" => { if let Some(f) = X::last().and_then(|x| x.file).map(PathBuf::from).filter(|f| f.exists()) { if name == "export.play" { let _ = desk.open(&f); } else { desk.reveal(&f) } } Ok(Value::Null) }
        "export.pickDir" => { let Some(d) = desk.pick_folder(Path::new(s("dir")), None) else { return Ok(json!({"dir": s("dir")})) }; PICKED.lock().unwrap_or_else(|e| e.into_inner()).push(text(&d)); Ok(json!({"dir": text(&d)})) }
        _ => no("Unknown request"),
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn knows_every_request_the_window_may_make() {
        let api = include_str!("../../src/shared/api.ts");
        let list = api.split("export const CALLS = [").nth(1).and_then(|t| t.split(']').next()).unwrap();
        let mut told: Vec<&str> = list.split('\'').skip(1).step_by(2).collect();
        let mut known: Vec<&str> = SHAPES.keys().copied().collect();
        told.sort();
        known.sort();
        assert_eq!(told, known);
    }
}
