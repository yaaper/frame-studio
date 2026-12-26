//! From a story to a film, and every request to Claude after that.
use crate::agent::Event;
use crate::bus;
use crate::checks::{cut_sheets, review_sheet};
use crate::claude::{self, Handle, Outcome};
use crate::fail::{Fail, Res, no};
use crate::files::{log, now, remove, text, today, uid};
use crate::js::{head, trim};
use crate::looks::caption_style;
use crate::media::{clip, speak, take_sound, voice};
use crate::model::*;
use crate::prompts as say_to;
use crate::settings::settings;
use crate::stage::{self, spoken};
use crate::store::{self, Activity, How, at, change, project, quiet, studio_says};
use crate::sketch;
use crate::sound::{self, Kind};
use crate::speech;
use crate::timing::{fit_durations, snap, total};
use crate::variety;
use crate::words::plain;
use indexmap::IndexMap;
use serde::Deserialize;
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, mpsc};

#[derive(Clone, Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Action {
    /// No scene means the whole film. An element narrows the request to one part of that scene.
    Direct { #[serde(rename = "sceneId")] scene: Option<String>, #[serde(default)] element: Option<String>, text: String, #[serde(default)] files: Vec<String> },
    /// Answers the question Claude stopped on.
    Answer { text: String },
    Regenerate { #[serde(rename = "sceneId")] scene: String },
    Add { after: Option<String>, text: String, seconds: f64 },
    /// The words for the post.
    Publish,
    /// New music or new sounds, with a wish or without one.
    Score { what: String, #[serde(default)] text: String },
    /// Plays music and sounds again for the cut as it is now.
    Fit,
    Resume,
}
#[derive(Default)]
struct Notes { open: Option<String>, seen: HashMap<String, String>, broken: IndexMap<String, Vec<String>>, changed: HashSet<String>, why: String, only: Option<String>,
    /// Only the plan exists, and only the plan is changed.
    planning: bool }
enum Turn { Scene(String), Wait(mpsc::Sender<()>) }
struct Job { id: String, stop: Handle, notes: Mutex<Notes>, line: Mutex<mpsc::Sender<Turn>> }
static JOBS: LazyLock<Mutex<HashMap<String, Handle>>> = LazyLock::new(Mutex::default);
fn jobs() -> MutexGuard<'static, HashMap<String, Handle>> { JOBS.lock().unwrap_or_else(|e| e.into_inner()) }

fn say(id: &str, words: impl Into<String>, scene: Option<&str>, tone: &str) {
    let a = Activity { at: now(), text: words.into(), scene_id: scene.map(String::from), tone: tone.into() };
    store::set_activity(id, Some(a.clone()));
    bus::send("project.activity", json!({"id": id, "activity": a}));
}
fn working(id: &str, words: impl Into<String>, scene: Option<&str>) { say(id, words, scene, "work") }
fn set_scene(id: &str, scene: &str, f: impl Fn(&mut Scene)) -> Res { change(id, quiet(), |p| p.scenes.iter_mut().filter(|s| s.id == scene).for_each(f)) }
fn set_stage(id: &str, s: &str, error: Option<String>) -> Res { change(id, quiet(), |p| { p.work.stage = s.into(); p.work.error = error }) }
fn scene_in(s: &str) -> Option<String> { let i = s.match_indices("scene-").find(|(i, _)| s.get(*i..i + 9).is_some_and(is_scene_id))?.0; Some(s[i..i + 9].into()) }

impl Job {
    fn notes(&self) -> MutexGuard<'_, Notes> { self.notes.lock().unwrap_or_else(|e| e.into_inner()) }
    fn send(&self, t: Turn) { let _ = self.line.lock().unwrap_or_else(|e| e.into_inner()).send(t); }

    // ---- turning events into plain words -------------------------------------------------
    fn narrate(&self, e: Event, branch: bool) {
        let id = &self.id;
        match e {
            // The film remembers the conversation everything comes from, not its branches.
            Event::Session { .. } if branch => {}
            Event::Session { id: s } => { let _ = change(id, quiet(), |p| p.work.session = Some(s)); }
            Event::Limit { text } => say(id, text, None, "warn"),
            Event::Thinking => {
                let Ok(p) = project(id) else { return };
                if p.work.stage == "story" && p.direction.is_none() { return working(id, "Working out the story", None) }
                let next = (p.work.stage == "scenes").then(|| { let n = self.notes(); p.scenes.iter().find(|s| s.rev == 0 && s.state != "failed" && !n.seen.contains_key(&s.id)).cloned() }).flatten();
                let Some(s) = next else { return };
                if s.state == "planned" { let _ = set_scene(id, &s.id, |s| s.state = "generating".into()); }
                working(id, format!("Working out how “{}” moves", s.name), Some(&s.id));
            }
            Event::Tool { phase, name, path: Some(path), ok, .. } => self.tool(phase == "end", &name, &path, ok),
            _ => {}
        }
    }
    fn tool(&self, end: bool, name: &str, path: &str, ok: bool) {
        let id = &self.id;
        let base = fs::canonicalize(stage::path(id, "")).unwrap_or_default();
        let rel = Path::new(path).strip_prefix(&base).map(text).unwrap_or_else(|_| path.to_string());
        let key = scene_in(&rel);
        let scene = key.as_ref().and_then(|k| project(id).ok()?.scene(k).cloned());
        let writes = name == "Write" || name == "Edit";
        if end {
            // A finished scene is often touched several times in a row. It counts once Claude moves on.
            if let Some(s) = scene.filter(|_| writes && ok) { if s.rev == 0 { self.queue(&s.id) } else { self.notes().open = Some(s.id) } }
            return;
        }
        let left = { let mut n = self.notes(); if n.open.is_some() && n.open != key { n.open.take() } else { None } };
        if let Some(o) = left { self.queue(&o) }
        if name == "Skill" {
            let words = if path.contains("style-") { "Studying the look" } else if path.contains("story") || path.contains("short") { "Finding the shape of the story" } else if path.contains("quality") { "Getting ready to review" } else { "Preparing" };
            return working(id, words, None);
        }
        if writes && rel.contains("creative-direction") { return working(id, "Choosing the palette and the cast", None) }
        if writes && rel.contains("storyboard") { return working(id, "Drawing up the storyboard", None) }
        if writes && rel.starts_with("parts/") { return working(id, "Drawing what the scenes share", None) }
        if writes && rel.contains("publish.json") { return working(id, "Writing the words for the post", None) }
        let Some(s) = scene else { return };
        if writes {
            if self.notes().only.as_ref().is_some_and(|o| *o != s.id) && s.rev > 0 || !rel.ends_with("scene.html") { return }
            if s.state != "generating" { let _ = set_scene(id, &s.id, |s| s.state = "generating".into()); }
            working(id, if s.rev > 0 { format!("Reworking “{}”", s.name) } else { format!("Animating “{}”", s.name) }, Some(&s.id));
        } else if name == "Read" && rel.starts_with("review") { working(id, format!("Looking over “{}”", s.name), Some(&s.id)) }
    }

    // ---- taking scenes in ------------------------------------------------------------------
    fn queue(&self, scene: &str) {
        // A request about one scene can only change that scene, or bring in a new one.
        let other = self.notes().only.as_ref().is_some_and(|o| o != scene);
        if other && project(&self.id).ok().and_then(|p| p.scene(scene).map(|s| s.rev > 0)).unwrap_or(false) { return }
        self.send(Turn::Scene(scene.into()));
    }
    fn settle(&self) { let (tx, rx) = mpsc::channel(); self.send(Turn::Wait(tx)); let _ = rx.recv(); }
    fn sweep(&self) -> Res {
        self.notes().open = None;
        for s in project(&self.id)?.scenes { self.queue(&s.id) }
        self.settle();
        Ok(())
    }
    fn ingest(&self, scene: &str) {
        if self.stop.is_cancelled() { return }
        let Some((mark, html, meta)) = stage::mark_of(&self.id, scene) else { return };
        let why = { let mut n = self.notes(); if n.seen.get(scene) == Some(&mark) { return } n.seen.insert(scene.into(), mark); n.why.clone() };
        match stage::take_in(&self.id, scene, &html, &meta, &why) {
            Err(e) => log(format!("Scene {scene}: {e}")),
            Ok(Err(errors)) => { self.notes().broken.insert(scene.into(), errors); }
            Ok(Ok(name)) => { { let mut n = self.notes(); n.broken.shift_remove(scene); n.changed.insert(scene.into()); } if !name.is_empty() { say(&self.id, format!("“{name}” is ready"), Some(scene), "done") } }
        }
    }

    // ---- running Claude --------------------------------------------------------------------
    fn ask(&self, prompt: &str, session: Option<&str>, branch: bool) -> Res<Outcome> {
        if self.stop.is_cancelled() { return Err(Fail::Stop) }
        let file = at(&self.id, &format!("logs/{}.jsonl", today()));
        if let Some(d) = file.parent() { fs::create_dir_all(d)? }
        let mut raw = fs::OpenOptions::new().create(true).append(true).open(file).ok();
        let cwd = fs::canonicalize(stage::path(&self.id, ""))?;
        Ok(claude::run(&cwd, prompt, session, branch, &self.stop, |e| self.narrate(e, branch), |l| if !l.contains("\"thinking_tokens\"") { if let Some(f) = raw.as_mut() { let _ = writeln!(f, "{l}"); } }))
    }
    fn turn(&self, prompt: impl Fn(bool) -> Res<String>) -> Res<Outcome> {
        let id = &self.id;
        let session = project(id)?.work.session;
        let mut r = self.ask(&prompt(session.is_none())?, session.as_deref(), false)?;
        if r.reason == "lost-session" { r = self.ask(&prompt(true)?, None, false)? }
        self.check(&r)?;
        self.sweep()?;
        Ok(r)
    }
    /// Whether a run of Claude ended well, or why it did not, for the person.
    fn check(&self, r: &Outcome) -> Res {
        let id = &self.id;
        if self.stop.is_cancelled() || r.reason == "cancelled" { return Err(Fail::Stop) }
        if !r.denied.is_empty() {
            log(format!("Refused: {}", r.denied.join(", ")));
            let mut kinds: Vec<&str> = vec![];
            for d in &r.denied { let k = d.split(' ').next().unwrap_or(""); if !kinds.contains(&k) && kinds.len() < 3 { kinds.push(k) } }
            studio_says(id, self.notes().only.clone().as_deref(), format!("Claude wanted to do something this studio does not allow ({}), so it was refused. Nothing outside this film was touched.", kinds.join(", ")));
        }
        if !r.ok {
            return no(match r.reason {
                "signed-out" => "Claude Code needs you to sign in again. Open Settings to do that, then continue.".to_string(),
                "limit" => "Your Claude plan has reached its usage limit for now. Everything drawn so far is saved. Continue when the limit resets.".into(),
                "failed" => format!("Claude Code stopped early. {}", head(&r.text, 220)),
                _ => "Claude Code stopped early.".into(),
            });
        }
        Ok(())
    }
    /// Draws several parts of the film at once. Each part goes on from the same conversation, so all of them know the plan and
    /// have seen the first scene.
    fn side_by_side(&self, parts: &[Vec<Scene>]) -> Res {
        let p = project(&self.id)?;
        let session = p.work.session.clone();
        let done: Vec<Res<Outcome>> = std::thread::scope(|t| {
            let l: Vec<_> = parts.iter().map(|mine| { let (p, session) = (&p, session.as_deref()); t.spawn(move || self.ask(&say_to::part_of_scenes(p, mine), session, true)) }).collect();
            l.into_iter().map(|h| h.join().unwrap_or_else(|_| no("Drawing stopped"))).collect()
        });
        self.sweep()?;
        // What the others drew is in the film already when one of them fails. A conversation that is lost is asked again in one piece.
        for r in done { let r = r?; if r.reason != "lost-session" { self.check(&r)? } }
        Ok(())
    }
    /// Gives Claude the exact errors, up to twice, before giving up on a scene.
    fn repair(&self) -> Res {
        for _ in 0..2 {
            let broken: Vec<(String, Vec<String>)> = self.notes().broken.clone().into_iter().collect();
            for (scene, errors) in broken {
                let Some(s) = project(&self.id)?.scene(&scene).cloned() else { self.notes().broken.shift_remove(&scene); continue };
                working(&self.id, format!("Fixing “{}”", s.name), Some(&scene));
                self.turn(|_| Ok(say_to::repair(&scene, &errors)))?;
            }
        }
        let broken = self.notes().broken.clone();
        for (scene, errors) in broken {
            // An older version that works is always better than a new one that does not.
            set_scene(&self.id, &scene, |s| if s.rev > 0 { s.state = "ready".into(); s.problems.clear() } else { s.state = "failed".into(); s.problems = errors.clone() })?;
        }
        Ok(())
    }

    // ---- storyboard ------------------------------------------------------------------------
    fn develop(&self) -> Res {
        let id = &self.id;
        set_stage(id, "story", None)?;
        working(id, "Reading your story", None);
        let before = variety::recent(id);
        let pictures = project(id)?.brief.pictures && sketch::ready();
        if project(id)?.brief.pictures && !pictures { studio_says(id, None, "No picture program is set up, so this film is drawn without reference pictures. Add one in Settings.") }
        let mut r = self.turn(|_| { let mut p = project(id)?; p.brief.pictures = pictures; Ok(say_to::story(&p, &before)) })?;
        let brief = project(id)?.brief;
        let mut plan = stage::read_new_plan(id);
        for _ in 0..2 {
            // A plan that cannot be used comes first. One that works is still compared with the films before it.
            let (errors, words) = match &plan {
                Err(e) => (e.clone(), "Tidying the storyboard"),
                Ok((b, d)) => {
                    let close: Vec<String> = variety::alike(&brief, b, d, &before).into_iter().map(|a| a.fix).collect();
                    let words = if close.is_empty() { "Tidying the storyboard" } else { "Setting it apart from your other films" };
                    let mut all = close;
                    all.extend(variety::unnamed(d));
                    if stage::read_publish(id).is_none() { all.push("publish.json is missing, or has no title and description. Load reel:publish and write it".into()) }
                    if pictures { if let Err(e) = sketch::wanted(id) { all.push(e) } }
                    (all, words)
                }
            };
            if errors.is_empty() { break }
            working(id, words, None);
            let list = errors.iter().map(|e| format!("- {e}")).collect::<Vec<_>>().join("\n");
            r = self.turn(|_| Ok(format!("The app cannot use this plan yet:\n{list}\n\nFix those files. Then reply with one or two plain sentences about the film for the person who asked.")))?;
            plan = stage::read_new_plan(id);
        }
        let (board, direction) = plan.map_err(|e| format!("The storyboard could not be used. {}", e.first().map_or("", String::as_str)))?;
        let close = variety::alike(&brief, &board, &direction, &before);
        let post = stage::read_publish(id);
        let p = project(id)?;
        let lengths = fit_durations(&board.scenes.iter().map(|s| s.duration).collect::<Vec<_>>(), p.brief.seconds, p.fps);
        let scale: HashMap<String, f64> = board.scenes.iter().zip(&lengths).map(|(s, l)| (s.id.clone(), l / s.duration)).collect();
        let scenes: Vec<Scene> = board.scenes.iter().zip(&lengths).enumerate().map(|(i, (s, l))| Scene {
            purpose: s.purpose.clone(), camera: s.camera.clone(), transition: if i == 0 { Transition::cut() } else { Transition { kind: s.transition.kind.clone(), duration: s.transition.duration.min(l / 2.0) } },
            plan: s.plan().map(|x| Plan { beats: x.beats.into_iter().map(|b| Word { at: trim(b.at * l / s.duration, 2), ..b }).collect(), ..x }),
            ..Scene::planned(s.id.clone(), s.name.clone(), s.description.clone(), *l)
        }).collect();
        let said = |k: &str| direction.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
        let name = [p.brief.title.trim().to_string(), board.title.clone().unwrap_or_default(), said("title")].into_iter().find(|t| !t.is_empty()).unwrap_or(p.name.clone());
        let mut captions_like = caption_style(&p.brief.style, p.width);
        if p.brief.captions != "auto" && p.brief.captions != "off" { captions_like.look = p.brief.captions.clone() }
        let captions: Vec<Caption> = if p.brief.captions == "off" { vec![] } else {
            board.scenes.iter().filter(|s| !(p.brief.narration && !s.narration.trim().is_empty())).flat_map(|s| s.captions.iter().map(|c| Caption { id: format!("sb-{}", uid(4)), text: c.text.clone(), scene_id: Some(s.id.clone()), start: c.at * scale[&s.id], duration: c.duration * scale[&s.id], at: vec![] })).collect()
        };
        change(id, How::default(), |p| { p.scenes = scenes; p.direction = Some(direction); p.name = name; p.caption_style = captions_like; p.captions = captions; p.audio = vec![]; p.publish = post })?;
        if !r.text.is_empty() { studio_says(id, None, plain(&r.text)) }
        // Being close to another film is no reason to refuse this one. The person decides.
        if !close.is_empty() { studio_says(id, None, variety::note(&close)) }
        Ok(())
    }
    /// Everything that is made from the plan before the first scene: the voice, the reference pictures, the music.
    fn prepare(&self) -> Res {
        let id = &self.id;
        let p = project(id)?;
        // Words that have no recording and no captions yet.
        let silent = |s: &BoardScene| !s.narration.trim().is_empty() && !p.audio.iter().any(|a| a.kind == "narration" && a.scene_id.as_deref() == Some(&s.id)) && !p.captions.iter().any(|c| spoken(c) && c.scene_id.as_deref() == Some(&s.id));
        let words: Vec<BoardScene> = stage::board_of(&p).scenes.into_iter().filter(silent).collect();
        // The pictures are made while the voice is recorded. Neither needs the other.
        let drawn = std::thread::scope(|t| -> Res<Res> {
            let art = t.spawn(|| self.sketch());
            if p.brief.narration && !words.is_empty() {
                let (voice, captions) = voice_for(id, &words).unwrap_or_else(|e| { studio_says(id, None, e.to_string()); (vec![], vec![]) });
                let silent = voice.is_empty() && settings().voice_command.is_empty();
                change(id, How::default(), |p| { p.audio.extend(voice); p.captions.extend(captions) })?;
                if silent { studio_says(id, None, "No voice is set up, so the narration is shown as captions. Add a voice in Settings, or import a recording in Editor View.") }
            }
            // The music is written while the pictures are being made. It needs the voice, but not the scenes.
            self.compose()?;
            Ok(art.join().unwrap_or_else(|_| no("The reference pictures stopped")))
        })?;
        drawn
    }
    /// Has the reference pictures made that are still missing. Without them the film is drawn all the same.
    fn sketch(&self) -> Res {
        let id = &self.id;
        let p = project(id)?;
        if !p.brief.pictures || !sketch::ready() { return Ok(()) }
        let todo: Vec<Reference> = sketch::wanted(id).unwrap_or_default().into_iter().filter(|r| !p.pictures.iter().any(|x| x.id == r.id)).collect();
        if todo.is_empty() { return Ok(()) }
        let told = |n: usize| if n < todo.len() { working(id, format!("Drawing reference pictures, {} of {}", n + 1, todo.len()), None) };
        told(0);
        let (made, lost) = sketch::draw(&p, &todo, &self.stop, told);
        change(id, quiet(), |p| p.pictures.extend(made.iter().cloned()))?;
        stage::show_pictures(&project(id)?)?;
        stage::show_parts(&project(id)?)?;
        stage::take_parts(id)?;
        if self.stop.is_cancelled() { return Err(Fail::Stop) }
        if lost > 0 { studio_says(id, None, format!("{lost} of {} reference pictures could not be made. The film is drawn without {}.", todo.len(), if lost > 1 { "them" } else { "it" })) }
        Ok(())
    }
    // ---- sound -----------------------------------------------------------------------------
    /// The music of a film: written for it, or a track the person chose.
    fn compose(&self) -> Res {
        let id = &self.id;
        let p = project(id)?;
        if p.brief.music == "off" || p.audio.iter().any(|a| a.kind == "music") { return Ok(()) }
        if let Some(item) = p.brief.music.strip_prefix(OWN) {
            return match own_track(&p, item) { Ok(l) => change(id, How::default(), |p| p.audio.extend(l)), Err(e) => { studio_says(id, None, format!("Your track could not be used. {e}")); Ok(()) } };
        }
        self.score(Kind::Music, "")
    }
    fn noises(&self) -> Res {
        let p = project(&self.id)?;
        if !p.brief.sfx || p.audio.iter().any(|a| sound::made(a, Kind::Sounds)) || !p.scenes.iter().any(|s| s.rev > 0) { return Ok(()) }
        self.score(Kind::Sounds, "")
    }
    /// Has Claude write music or sounds. A film without them is still a film, so giving up on them never stops it.
    fn score(&self, k: Kind, wish: &str) -> Res {
        let id = &self.id;
        let what = if k == Kind::Music { "music" } else { "sounds" };
        working(id, if k == Kind::Music { "Writing the music" } else { "Making the sounds" }, None);
        remove(&stage::path(id, k.file()));
        self.turn(|fresh| { let p = project(id)?; Ok(if k == Kind::Music { say_to::music(&p, wish, fresh) } else { say_to::sounds(&p, wish, fresh) }) })?;
        if !self.play(k, true)? { studio_says(id, None, format!("The {what} for this film did not work out, so it has none yet. Ask for {} in Editor View, under Audio.", if k == Kind::Music { "it" } else { "them" })) }
        Ok(())
    }
    /// Plays the script that lies on the stage. Claude hears what is wrong with it, twice at most. Says whether there is sound now.
    fn play(&self, k: Kind, fussy: bool) -> Res<bool> {
        let id = &self.id;
        let mut good: Option<(String, Vec<Audio>)> = None;
        for round in 0..3 {
            let script = fs::read_to_string(stage::path(id, k.file())).unwrap_or_default();
            if self.stop.is_cancelled() { return Err(Fail::Stop) }
            working(id, if k == Kind::Music { "Playing the music" } else { "Making the sounds" }, None);
            let r = if script.trim().is_empty() { Err(vec![format!("{} is missing", k.file())]) } else { sound::perform(&project(id)?, k, &script)? };
            let list = match r {
                Ok(m) => { good = Some((script, m.clips)); if m.advice.is_empty() || !fussy || round > 0 { break } m.advice }
                Err(e) => { log(format!("{}: {}", k.file(), e.join(" | "))); if good.is_some() { break } e }
            };
            if round < 2 { self.turn(|_| Ok(say_to::sound_again(k.file(), &list)))?; }
        }
        let Some((script, clips)) = good else { return Ok(false) };
        sound::keep_script(id, k, &script)?;
        take_clips(id, k, clips, How::default())?;
        Ok(true)
    }
    /// After an edit: new scripts are played, and old ones are played again when the film around them changed.
    fn resound(&self) -> Res {
        let id = &self.id;
        for k in [Kind::Music, Kind::Sounds] {
            let (old, new) = (sound::script(id, k), fs::read_to_string(stage::path(id, k.file())).ok());
            if new.is_some() && new != old { self.play(k, false)?; continue }
            match sound::again(&project(id)?, k) {
                Ok(Some(clips)) => take_clips(id, k, clips, How::default())?,
                Ok(None) => {}
                // A moment or a word that the script waits for is gone.
                Err(e) => { self.turn(|_| Ok(say_to::sound_again(k.file(), &[e.to_string()])))?; self.play(k, false)?; }
            }
        }
        Ok(())
    }
    fn draw_all(&self) -> Res {
        let id = &self.id;
        set_stage(id, "scenes", None)?;
        let todo = || -> Res<Vec<Scene>> { Ok(project(id)?.scenes.into_iter().filter(|s| s.rev == 0).collect()) };
        let all = todo()?;
        if all.len() > 2 {
            // The first scene alone: it sets the level, and nobody has to wait for the whole film to be thought through.
            self.turn(|fresh| Ok(say_to::scenes(&project(id)?, &all[..1], fresh)))?;
            self.repair()?;
            let rest = todo()?;
            // Neighbours stay together, because one scene goes on where the other ended.
            if !rest.is_empty() { let hands = if rest.len() > 5 { 3 } else { 2 }; self.side_by_side(&rest.chunks(rest.len().div_ceil(hands)).map(<[Scene]>::to_vec).collect::<Vec<_>>())? }
        } else if !all.is_empty() { self.turn(|fresh| Ok(say_to::scenes(&project(id)?, &todo()?, fresh)))?; }
        self.repair()?;
        // Claude can stop after a few scenes of a long film. Ask for the rest rather than leaving gaps.
        for _ in 0..2 {
            if !todo()?.iter().any(|s| s.state != "failed") { break }
            self.turn(|_| Ok(say_to::scenes(&project(id)?, &todo()?, false)))?;
            self.repair()?;
        }
        for s in todo()?.iter().filter(|s| s.state != "failed") { set_scene(id, &s.id, |s| { s.state = "failed".into(); s.problems = vec!["This scene was not drawn".into()] })? }
        Ok(())
    }
    fn review(&self) -> Res {
        let id = &self.id;
        set_stage(id, "review", None)?;
        working(id, "Reviewing the frames", None);
        remove(&stage::path(id, "review"));
        let p = project(id)?;
        std::thread::scope(|t| for s in p.scenes.iter().filter(|s| s.rev > 0) { let p = &p; t.spawn(move || review_sheet(p, s, &stage::path(&p.id, &format!("review/{}.jpg", s.id)))); });
        let cuts = cut_sheets(&p, &stage::path(id, "review"));
        let problems: Vec<(String, Vec<String>)> = p.scenes.iter().filter(|s| !s.problems.is_empty()).map(|s| (s.id.clone(), s.problems.clone())).collect();
        let r = self.turn(|_| Ok(say_to::review(&project(id)?, &problems, &cuts)))?;
        self.repair()?;
        if !r.text.is_empty() { studio_says(id, None, plain(&r.text)) }
        Ok(())
    }

    /// After an edit, takes in whatever changed in the plan: order, lengths, captions, sounds, new or dropped scenes.
    fn merge(&self, before: &str) -> Res {
        let id = &self.id;
        let changed = fs::read_to_string(stage::path(id, "storyboard.json")).is_ok_and(|t| t != before);
        if changed {
            match stage::read_plan(id) {
                Err(e) => { log(format!("Storyboard edit ignored: {}", e.join(" | "))); return Ok(()) }
                Ok((board, _)) => merge_board(id, &board, &shaped(&BOARD, &serde_json::from_str(before)?)?, self.notes().planning)?,
            }
        }
        if let Some(mut d) = stage::read_direction(id) {
            // An edit that rewrites the direction does not lose the hook or the shape of the story.
            for k in ["hook", "arc", "rule", "shared"] { if !d.contains_key(k) { if let Some(h) = project(id)?.direction.as_ref().and_then(|x| x.get(k)) { d.insert(k.into(), h.clone()); } } }
            if project(id)?.direction.as_ref() != Some(&d) { change(id, How::default(), |p| p.direction = Some(d))? }
        }
        Ok(())
    }
}
/// Takes the words for the post when Claude wrote new ones. The cover is the person's choice and stays.
fn take_words(id: &str, before: Option<&Publish>) -> Res<bool> {
    let Some(k) = stage::read_publish(id).filter(|k| Some(k) != before) else { return Ok(false) };
    change(id, quiet(), |p| p.publish = Some(Publish { cover: p.publish.as_ref().and_then(|x| x.cover.clone()), ..k }))?;
    Ok(true)
}
fn merge_board(id: &str, board: &Board, was: &Board, planning: bool) -> Res {
    let p = project(id)?;
    let old_scene = |k: &str| was.scenes.iter().find(|x| x.id == k);
    let mut next = p.clone();
    next.scenes = board.scenes.iter().map(|s| {
        let duration = snap(s.duration, p.fps).max(0.5);
        let mut x = match p.scene(&s.id) {
            Some(old) => Scene { duration: if old_scene(&s.id).is_some_and(|w| w.duration == s.duration) { old.duration } else { duration }, ..old.clone() },
            None => Scene::planned(s.id.clone(), String::new(), String::new(), duration),
        };
        x.name = s.name.clone(); x.description = s.description.clone(); x.purpose = s.purpose.clone(); x.camera = s.camera.clone(); x.transition = s.transition.clone(); x.plan = s.plan().or(x.plan);
        x
    }).collect();
    if let Some(t) = board.title.as_ref().filter(|t| !t.is_empty() && Some(*t) != was.title.as_ref()) { next.name = t.clone() }
    let differs = |f: &dyn Fn(&BoardScene) -> serde_json::Value| { let l = |b: &Board| b.scenes.iter().map(|s| json!([s.id, f(s)])).collect::<Vec<_>>(); l(board) != l(was) };
    // New words are spoken and captioned again. The rest of the voice stays as it is.
    let resaid: Vec<BoardScene> = board.scenes.iter().filter(|s| s.narration.trim() != old_scene(&s.id).map_or("", |w| w.narration.trim())).cloned().collect();
    let stale = |k: &Option<String>| k.as_ref().is_some_and(|k| resaid.iter().any(|s| s.id == *k));
    next.audio.retain(|a| a.kind != "narration" || !stale(&a.scene_id));
    if differs(&|s| json!(s.captions)) {
        next.captions.retain(|c| c.scene_id.is_none() || spoken(c));
        next.captions.extend(board.scenes.iter().flat_map(|s| s.captions.iter().map(|c| Caption { id: format!("sb-{}", uid(4)), text: c.text.clone(), scene_id: Some(s.id.clone()), start: c.at, duration: c.duration, at: vec![] })));
    }
    next.captions.retain(|c| !spoken(c) || !stale(&c.scene_id));
    let gone = |k: &Option<String>| k.as_ref().is_some_and(|k| !board.scenes.iter().any(|s| s.id == *k));
    next.audio.retain(|a| !gone(&a.scene_id));
    next.captions.retain(|c| !gone(&c.scene_id));
    change(id, How::default(), |p| *p = Project { notes: p.notes.clone(), work: p.work.clone(), ..next })?;
    if !planning && resaid.iter().any(|s| !s.narration.trim().is_empty()) {
        match voice_for(id, &resaid) { Ok((audio, captions)) => change(id, How::default(), |p| { p.audio.extend(audio); p.captions.extend(captions) })?, Err(e) => studio_says(id, None, e.to_string()) }
    }
    Ok(())
}

// ---- sound and voice -------------------------------------------------------------------------
/// A film's own track is named like this in the brief.
const OWN: &str = "item:";
/// The person's own track, as long as the film. A short one goes on from its beginning, without a hole.
fn own_track(p: &Project, item: &str) -> Res<Vec<Audio>> {
    let s = take_sound(&p.id, item)?;
    let end = total(p);
    let mut first = clip("music", &s.name, &s.file, s.duration);
    sound::balance(p, &mut first);
    let (mut out, mut at) = (vec![], 0.0);
    while at < end - 0.5 {
        let last = at + s.duration >= end;
        out.push(Audio { id: format!("sb-{}", uid(4)), start: at, duration: s.duration.min(end - at), fade_in: if at > 0.0 { 2.0 } else { 0.0 }, fade_out: if last { (end / 6.0).min(2.0) } else { 2.0 }, ..first.clone() });
        at += (s.duration - 2.0).max(1.0);
    }
    Ok(out)
}
/// Puts new sound into the film and throws away recordings nobody needs any more.
fn take_clips(id: &str, k: Kind, mut clips: Vec<Audio>, how: How) -> Res {
    let p = project(id)?;
    // New music has to find its level. After that, the level belongs to the person.
    if k == Kind::Music && !p.audio.iter().any(|a| sound::made(a, k)) { for c in &mut clips { sound::balance(&p, c) } }
    change(id, how, |p| { sound::exchange(p, k, clips); })?;
    sound::tidy(id, &project(id)?);
    Ok(())
}
/// Breaks words into pieces short enough to read, where a speaker would breathe.
fn phrases(t: &str) -> Vec<String> {
    let mut out: Vec<String> = vec![];
    let mut cur: Vec<&str> = vec![];
    for w in t.split_whitespace() { cur.push(w); if (w.ends_with(['.', '!', '?', ';', ':', ',']) && cur.len() >= 3) || cur.len() >= 7 { out.push(cur.join(" ")); cur.clear() } }
    if !cur.is_empty() { match out.last_mut().filter(|_| cur.len() < 3) { Some(l) => { l.push(' '); l.push_str(&cur.join(" ")) } None => out.push(cur.join(" ")) } }
    out
}
/// A scene is seen for a moment before its voice begins.
const BREATH: f64 = 0.15;
/// Every piece appears with its first word and goes when the next one comes, or shortly after its last word: text, start, length, words.
fn on_the_words<'a>(parts: &'a [String], h: &speech::Heard) -> Vec<(&'a str, f64, f64, Vec<f64>)> {
    let mut n = 0;
    parts.iter().filter_map(|t| {
        let k = t.split_whitespace().count();
        let words = h.said.get(n..n + k).filter(|w| !w.is_empty())?;
        let (from, end) = (words[0].at, h.ends[n + k - 1]);
        n += k;
        let gone = match h.said.get(n) { Some(w) if w.at - end < 0.5 => w.at, _ => end + 0.25 };
        Some((t.as_str(), from, (gone - from).max(0.1), words.iter().map(|w| trim(w.at - from, 3)).collect()))
    }).collect()
}
fn voice_for(id: &str, board: &[BoardScene]) -> Res<(Vec<Audio>, Vec<Caption>)> {
    let p = project(id)?;
    let (mut audio, mut captions) = (vec![], vec![]);
    for sc in board {
        let Some(scene) = p.scene(&sc.id).filter(|_| !sc.narration.trim().is_empty()) else { continue };
        let mut heard = speech::Heard::default();
        let mut len = (scene.duration - 0.2).min(sc.narration.split_whitespace().count() as f64 / 2.3);
        if !settings().voice_command.is_empty() {
            working(id, format!("Recording the voice for “{}”", scene.name), Some(&scene.id));
            let (file, d) = speak(id, &sc.narration)?;
            len = d;
            // The voice is never cut off: a scene that is too short for it waits.
            let need = snap(d + 0.35, p.fps);
            if need > scene.duration { set_scene(id, &scene.id, |s| { s.duration = need; s.authored = need })? }
            let (said, h) = voice(id, &head(&format!("Voice: {}", sc.narration), 80), &file, d, &sc.narration);
            heard = h;
            audio.push(Audio { id: format!("sb-{}", uid(4)), scene_id: Some(scene.id.clone()), start: BREATH, ..said });
        }
        if p.brief.captions == "off" { continue }
        let parts = phrases(&sc.narration);
        let caption = |text: &str, start: f64, duration: f64, at: Vec<f64>| Caption { id: format!("vo-{}", uid(4)), text: head(text, 240), scene_id: Some(scene.id.clone()), start, duration, at };
        if !heard.said.is_empty() {
            captions.extend(on_the_words(&parts, &heard).into_iter().map(|(t, from, long, at)| caption(t, BREATH + from, long, at)));
            continue;
        }
        // Without a voice to listen to, longer pieces get more time.
        let chars: usize = parts.iter().map(|x| crate::js::len(x)).sum();
        let mut at = BREATH;
        for t in parts { let d = len * crate::js::len(&t) as f64 / chars as f64; captions.push(caption(&t, at, d.max(0.4), vec![])); at += d }
    }
    Ok((audio, captions))
}

// ---- public ------------------------------------------------------------------------------------
/// Nothing is being drawn once the work is over, also when a file was written again without a change.
fn rest(id: &str) {
    if project(id).is_ok_and(|p| p.scenes.iter().any(|s| s.state == "generating")) { let _ = change(id, quiet(), |p| for s in p.scenes.iter_mut().filter(|s| s.state == "generating") { s.state = if s.rev > 0 { "ready" } else { "planned" }.into(); s.problems.clear() }); }
}
const WAIT: &str = "Claude is still working on this film. Wait for it to finish, or stop it.";
pub fn is_running(id: &str) -> bool { jobs().contains_key(id) }
pub fn stop(id: &str) { let h = jobs().get(id).cloned(); if let Some(h) = h { h.cancel(); say(id, "Stopping", None, "warn") } }
pub fn stop_all() { for h in jobs().values() { h.cancel() } }

fn work(id: &str, why: &str, body: impl FnOnce(&Job) -> Res, on_fail: impl FnOnce(&Fail)) -> Res {
    let stop = Handle::default();
    { let mut j = jobs(); if j.contains_key(id) { return no(WAIT) } j.insert(id.into(), stop.clone()); }
    let (tx, rx) = mpsc::channel::<Turn>();
    let job = Arc::new(Job { id: id.into(), stop, notes: Mutex::new(Notes { why: why.into(), ..Notes::default() }), line: Mutex::new(tx) });
    // Scenes are taken in one after another, while Claude is already drawing the next.
    let j = job.clone();
    std::thread::spawn(move || for t in rx { match t { Turn::Scene(s) => j.ingest(&s), Turn::Wait(done) => { let _ = done.send(()); if Arc::strong_count(&j) == 1 { break } } } });
    let r = (|| -> Res {
        store::set_busy(id, true)?;
        stage::lay_out(id)?;
        for s in project(id)?.scenes.iter().filter(|s| s.rev > 0) { if let Some((mark, ..)) = stage::mark_of(id, &s.id) { job.notes().seen.insert(s.id.clone(), mark); } }
        body(&job)
    })();
    if let Err(e) = &r {
        job.settle();
        if !matches!(e, Fail::Stop | Fail::Ask(_)) { log(format!("Work stopped: {e}")) }
        rest(id);
        on_fail(e);
    }
    rest(id);
    jobs().remove(id);
    store::set_activity(id, None);
    let _ = store::set_busy(id, false);
    let last = job.line.lock().unwrap_or_else(|e| e.into_inner()).clone();
    drop(job);
    let (tx, _rx) = mpsc::channel();
    let _ = last.send(Turn::Wait(tx));
    Ok(())
}
/// Story, scenes, review. Picks up wherever the film was left.
pub fn produce(id: &str) -> Res {
    work(id, "First drawing", |job| {
        if project(id)?.scenes.is_empty() {
            job.develop()?;
            let b = project(id)?.brief;
            // An idea is shown as a plan first, if the person wants that. A finished script is their own plan.
            if b.approve && !say_to::is_script(&b.story, b.seconds) {
                set_stage(id, "plan", None)?;
                say(id, "The plan is ready", None, "done");
                store::clear_undo(id);
                return store::snapshot(id, "The plan");
            }
        }
        if project(id)?.scenes.iter().any(|s| s.rev == 0) { job.prepare()? }
        job.draw_all()?;
        if settings().review_pass && project(id)?.scenes.iter().any(|s| s.rev > 0) { job.notes().why = "Review fixes".into(); job.review()? }
        // Sounds come last, when every moment they belong to is final.
        job.noises()?;
        let failed = project(id)?.scenes.iter().filter(|s| s.state == "failed").count();
        set_stage(id, "done", (failed > 0).then(|| format!("{failed} scene{} could not be drawn. Select it to try again.", if failed > 1 { "s" } else { "" })))?;
        say(id, "Your film is ready to watch", None, "done");
        store::clear_undo(id);
        store::snapshot(id, "First cut")
    }, |e| { let stopped = matches!(e, Fail::Stop); let _ = set_stage(id, if stopped { "cancelled" } else { "failed" }, (!stopped).then(|| e.to_string())); })
}
struct Wish { words: String, text: String, scene: Option<String>, element: Option<String>, files: Vec<String>, add: Option<(Option<String>, f64)>, again: bool }
pub fn act(id: &str, a: Action) -> Res {
    let wish = |words: String, text: String| Wish { words, text, scene: None, element: None, files: vec![], add: None, again: false };
    match a {
        Action::Resume => produce(id),
        Action::Publish => write_words(id),
        Action::Score { what, text } => write_sound(id, if what == "sounds" { Kind::Sounds } else { Kind::Music }, head(text.trim(), 1000)),
        Action::Fit => fit_sound(id),
        Action::Answer { text } => answer(id, &text),
        Action::Direct { scene, element, text, files } => { let t = text.trim().to_string(); if t.is_empty() { return Ok(()) } request(id, Wish { scene, element, files, ..wish(t, text) }) }
        Action::Regenerate { scene } => { let Some(s) = project(id)?.scene(&scene).cloned() else { return no("That scene is not in this film") }; request(id, Wish { scene: Some(scene), again: true, ..wish(format!("Draw “{}” again", s.name), String::new()) }) }
        Action::Add { after, text, seconds } => request(id, Wish { add: Some((after, seconds)), ..wish(format!("Add a scene: {}", text.trim()), text) }),
    }
}
/// New music or new sounds. The picture stays as it is.
fn write_sound(id: &str, k: Kind, wish: String) -> Res {
    if is_running(id) { return no(WAIT) }
    let p = project(id)?;
    if p.scenes.is_empty() { return no("There is no film to make sound for yet") }
    let (back, was) = (p.work.stage.clone(), p.work.stage.clone());
    let before = p.clone();
    work(id, "New sound", |job| {
        set_stage(id, "edit", None)?;
        job.notes().only = Some(String::new());
        // Music of another kind gives way to the new one, and the new one finds its own level.
        if k == Kind::Music { change(id, quiet(), |p| p.audio.retain(|a| a.kind != "music"))? }
        job.score(k, &wish)?;
        if !project(id)?.audio.iter().any(|a| sound::made(a, k)) { return no("The new sound did not work out.") }
        store::push_undo(id, before.clone());
        set_stage(id, &back, None)?;
        say(id, "Done", None, "done");
        Ok(())
    }, |e| {
        let _ = change(id, How::default(), |p| { p.audio = before.audio.clone(); p.work.stage = was; });
        if !matches!(e, Fail::Stop) { bus::toast(format!("{e} Your film is unchanged."), true) }
    })
}
/// The cut was changed by hand: music and sounds are played again for it. Claude is not needed.
fn fit_sound(id: &str) -> Res {
    if is_running(id) { return no(WAIT) }
    let mut n = 0;
    for k in [Kind::Music, Kind::Sounds] { if let Some(clips) = sound::again(&project(id)?, k)? { take_clips(id, k, clips, store::undoable())?; n += 1 } }
    bus::toast(if n > 0 { "Music and sounds fit the film again" } else { "They already fit the film" }, false);
    Ok(())
}
/// Only the words for the post. Nothing in the film changes.
fn write_words(id: &str) -> Res {
    let p = project(id)?;
    if p.scenes.is_empty() { return no("There is no film to write about yet") }
    let back = p.work.stage.clone();
    let was = back.clone();
    work(id, "Words for the post", |job| {
        set_stage(id, "edit", None)?;
        // No scene has this name, so none of them can be drawn over.
        job.notes().only = Some(String::new());
        working(id, "Writing the words for the post", None);
        let before = stage::read_publish(id);
        job.turn(|fresh| Ok(say_to::publish(&project(id)?, fresh)))?;
        if !take_words(id, before.as_ref())? { return no("Claude wrote no new words. Try again.") }
        set_stage(id, &back, None)?;
        say(id, "Done", None, "done");
        Ok(())
    }, |e| {
        let _ = set_stage(id, &was, None);
        if !matches!(e, Fail::Stop) { bus::toast(format!("{e} Your film is unchanged."), true) }
    })
}
fn request(id: &str, w: Wish) -> Res {
    if is_running(id) { return no(WAIT) }
    if project(id)?.work.ask.is_some() { dismiss(id)? }
    let before = project(id)?;
    let scene = w.scene.as_ref().and_then(|s| before.scene(s).cloned());
    let sid = scene.as_ref().map(|s| s.id.clone());
    let element = w.element.clone().filter(|_| scene.is_some());
    store::snapshot(id, &format!("Before “{}”", head(&w.words, 110)))?;
    let note = store::add_note(id, "you", w.words.clone(), sid.as_deref(), "working", vec![])?;
    let undo_point = project(id)?;
    let mut added: Option<String> = None;
    if let Some((after, seconds)) = &w.add {
        let new = store::fresh_scene_id(id)?;
        let s = Scene::planned(new.clone(), "New scene".into(), head(w.text.trim(), 1200), snap(*seconds, before.fps));
        let at = after.as_ref().map_or(0, |a| before.scenes.iter().position(|s| s.id == *a).map_or(0, |i| i + 1));
        change(id, How::default(), |p| p.scenes.insert(at.min(p.scenes.len()), s))?;
        added = Some(new);
    }
    let back = before.work.stage.clone();
    let target = sid.clone().or(added.clone());
    work(id, &w.words, |job| {
        set_stage(id, "edit", None)?;
        { let mut n = job.notes(); n.only = sid.clone(); n.planning = back == "plan"; }
        working(id, scene.as_ref().map_or("Thinking about your note".to_string(), |s| format!("Thinking about “{}”", s.name)), sid.as_deref());
        let given = stage::hand_over(id, &w.files)?;
        let board = fs::read_to_string(stage::path(id, "storyboard.json"))?;
        let post = stage::read_publish(id);
        let r = job.turn(|fresh| {
            let p = project(id)?;
            if let Some(i) = added.as_ref().and_then(|a| p.scenes.iter().position(|s| s.id == *a)) { return Ok(say_to::add_scene(&p, &p.scenes[i], i.checked_sub(1).map(|b| &p.scenes[b]), p.scenes.get(i + 1), fresh)) }
            Ok(match &scene { Some(s) if w.again => say_to::redraw(&p, s, fresh), Some(s) => say_to::direct_scene(&p, s, &w.text, fresh, element.as_deref(), &given), None => say_to::direct_film(&p, &w.text, fresh, &given) })
        })?;
        if let Some(q) = stage::question(id) { return Err(Fail::Ask(q)) }
        job.merge(&board)?;
        job.sweep()?;
        job.repair()?;
        // A redraw made for a new length should play at that length, not be stretched twice.
        let undrawn: Vec<Scene> = project(id)?.scenes.into_iter().filter(|s| s.rev == 0 && s.state != "failed").collect();
        if !undrawn.is_empty() && back != "plan" { job.turn(|fresh| Ok(say_to::scenes(&project(id)?, &undrawn, fresh)))?; job.repair()? }
        if back != "plan" { job.resound()? }
        // Done means the new drawing works. When it does not, the film goes back to how it was.
        let (broken, changed) = { let n = job.notes(); (n.broken.clone(), n.changed.len()) };
        if target.as_ref().is_some_and(|t| broken.contains_key(t)) { return no("The new drawing did not work, so it was not used.") }
        if target.is_none() && !broken.is_empty() && changed == 0 { return no("The new drawings did not work, so they were not used.") }
        let p = project(id)?;
        let changes = p.scenes.iter().filter_map(|s| { let from = undo_point.scene(&s.id).map_or(0, |x| x.rev); (from > 0 && from != s.rev).then(|| Change { scene_id: s.id.clone(), from: from.into(), to: s.rev.into() }) }).collect();
        take_words(id, post.as_ref())?;
        store::push_undo(id, undo_point.clone());
        set_stage(id, if p.drawn() || back == "idle" { "done" } else { &back }, None)?;
        store::note_status(id, &note, "done")?;
        let words = plain(&r.text);
        store::add_note(id, "studio", if words.is_empty() { "Done.".into() } else { words }, target.as_deref(), "done", changes)?;
        say(id, "Done", target.as_deref(), "done");
        Ok(())
    }, |e| {
        let question = if let Fail::Ask(q) = e { Some(q.clone()) } else { None };
        let stopped = matches!(e, Fail::Stop);
        // Nothing half-finished stays: go back to how the film was before the request, and keep what was changed by hand meanwhile.
        let _ = change(id, How::default(), |p| {
            let u = undo_point.clone();
            let audio = u.audio.iter().map(|c| p.audio.iter().find(|x| x.id == c.id).unwrap_or(c).clone()).collect();
            let work = Gen { stage: if back == "edit" { "done".into() } else { back.clone() }, error: None, ask: question.as_ref().map(|q| Ask { text: q.text.clone(), options: q.options.clone(), note_id: note.clone(), scene_id: sid.clone(), element: element.clone() }), session: p.work.session.clone() };
            *p = Project { name: p.name.clone(), fps: p.fps, normalize: p.normalize, muted_tracks: p.muted_tracks.clone(), hidden_tracks: p.hidden_tracks.clone(), caption_style: p.caption_style.clone(), publish: p.publish.clone(), notes: p.notes.clone(), audio, work, version: p.version, ..u };
        });
        let _ = store::note_status(id, &note, if question.is_some() { "queued" } else if stopped { "cancelled" } else { "failed" });
        if let Some(q) = question { return studio_says(id, sid.as_deref(), q.text) }
        if !stopped { let _ = store::add_note(id, "studio", format!("{e} Your film is unchanged."), sid.as_deref(), "failed", vec![]); }
    })
}
/// The person answered. The first request runs again with the answer added.
fn answer(id: &str, words: &str) -> Res {
    let p = project(id)?;
    let Some((ask, first)) = p.work.ask.as_ref().and_then(|a| p.notes.iter().find(|n| n.id == a.note_id).map(|n| (a.clone(), n.text.clone()))) else { return no("That question is no longer open") };
    change(id, quiet(), |p| p.work.ask = None)?;
    store::note_status(id, &ask.note_id, "done")?;
    let scene = ask.scene_id.filter(|s| p.scene(s).is_some());
    act(id, Action::Direct { scene, element: ask.element, text: head(&say_to::answered(&first, &ask.text, words.trim()), 4000), files: vec![] })
}
/// Forgets the question Claude asked, and keeps the film as it is.
pub fn dismiss(id: &str) -> Res {
    let Some(ask) = project(id)?.work.ask else { return Ok(()) };
    change(id, quiet(), |p| p.work.ask = None)?;
    store::note_status(id, &ask.note_id, "cancelled")
}
