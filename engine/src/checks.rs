//! Tries every scene out before it joins the film. The drawing itself happens in a process of its own, kept ready for a while.
use crate::draw::Job;
use crate::fail::{Res, no};
use crate::files::{now, text, write};
use crate::film::{origin, page};
use crate::js::{json as js_json, num};
use crate::lint;
use crate::model::{Audio, Caption, Project, Scene, Word};
use crate::run::{command, ffmpeg, kill_tree, run};
use crate::store::at;
use crate::timing::{abs_start, pace, scene_start, shown, total};
use serde_json::Value;
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Stdio};
use std::sync::{Mutex, mpsc};
use std::time::Duration;

pub struct Helper { child: Child, to: ChildStdin, from: mpsc::Receiver<Value> }
/// The studio's own program, started as a drawing process.
pub fn program() -> PathBuf { std::env::var_os("REEL_PROGRAM").map(PathBuf::from).unwrap_or_else(|| std::env::current_exe().unwrap_or_default()) }
impl Helper {
    pub fn start() -> Res<Helper> {
        let mut child = command(program()).arg("--draw").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|e| format!("The drawing process did not start. {e}"))?;
        let (Some(to), Some(out)) = (child.stdin.take(), child.stdout.take()) else { return no("The drawing process did not start") };
        let (tx, from) = mpsc::channel();
        std::thread::spawn(move || for l in BufReader::new(out).lines().map_while(Result::ok) { if let Ok(v) = serde_json::from_str(&l) { if tx.send(v).is_err() { break } } });
        Ok(Helper { child, to, from })
    }
    pub fn pid(&self) -> u32 { self.child.id() }
    pub fn give(&mut self, job: &Job) -> Res { writeln!(self.to, "{}", js_json(job))?; self.to.flush()?; Ok(()) }
    /// The next thing the process says. Nothing when it ended.
    pub fn hear(&self, limit: Duration) -> Option<Value> { self.from.recv_timeout(limit).ok() }
    pub fn runs(&mut self) -> bool { matches!(self.child.try_wait(), Ok(None)) }
}
impl Drop for Helper { fn drop(&mut self) { kill_now(self.child.id()); let _ = self.child.wait(); } }
fn kill_now(pid: u32) {
    #[cfg(unix)]
    // SAFETY: only the group this app started.
    unsafe { libc::kill(-(pid as i32), libc::SIGKILL); }
    #[cfg(windows)]
    kill_tree(pid);
}
pub fn end(pid: u32) { kill_tree(pid) }

static READY: Mutex<(Option<Helper>, u64)> = Mutex::new((None, 0));
/// Ends the waiting process, for when the app closes or the films move.
pub fn close() { if let Ok(mut r) = READY.try_lock() { r.0 = None } }
#[derive(Debug, Clone, Default)]
pub struct Seen { pub errors: Vec<String>, pub warnings: Vec<String>, pub hits: Vec<Word>, pub sights: Vec<Word> }
/// Loads one scene on its own, draws twelve frames of it, and reports what is wrong with them.
pub fn inspect(p: &Project, scene: &Scene, html: &str, out: &Path) -> Seen {
    let errors = lint::problems(&scene.id, html);
    if !errors.is_empty() { return Seen { errors, ..Seen::default() } }
    let r = (|| -> Res<Seen> {
        let _one = PAGE.lock().unwrap_or_else(|e| e.into_inner());
        let trial = alone(p, scene);
        write(&at(&p.id, "film-check.html"), page(&trial, &[(scene.id.clone(), html.to_string())].into_iter().collect(), 1.0))?;
        let v = ask(&Job::Inspect { url: format!("{}/film-check.html?solo={}&export&v={}", origin(&format!("p-{}", p.id)), scene.id, num(now())), scene: scene.id.clone(), width: p.width, height: p.height, duration: scene.duration, fps: p.fps, kinetic: p.brief.style == "kinetic-type", band: p.captions.iter().any(|c| c.scene_id.as_deref() == Some(&scene.id)).then_some(p.caption_style.y), out: out.to_path_buf() })?;
        let l = |k: &str| v[k].as_array().map(|a| a.iter().filter_map(Value::as_str).map(String::from).collect()).unwrap_or_default();
        Ok(Seen { errors: l("errors"), warnings: l("warnings"), hits: serde_json::from_value(v["hits"].clone()).unwrap_or_default(), sights: serde_json::from_value(v["sights"].clone()).unwrap_or_default() })
    })();
    r.unwrap_or_else(|e| Seen { errors: vec![e.to_string()], ..Seen::default() })
}
/// The film with nothing but this scene, and the voice and the words that belong to it. When all of a cut drawing is looked at,
/// they lie where they are said in the drawing.
fn alone(p: &Project, scene: &Scene) -> Project {
    let cut = p.scene(&scene.id).filter(|s| s.show.is_some() && scene.show.is_none());
    let from = p.scene(&scene.id).map_or(total(p), |s| scene_start(p, &s.id));
    let place = |k: Option<&str>, start: f64, long: f64| {
        let t = abs_start(p, k, start) - from;
        (t < p.scene(&scene.id).map_or(0.0, |s| s.duration) && t + long > 0.0).then(|| cut.map_or(t, |s| shown(s).0 + t * pace(s)))
    };
    Project {
        audio: p.audio.iter().filter_map(|a| place(a.scene_id.as_deref(), a.start, a.duration).map(|start| Audio { scene_id: Some(scene.id.clone()), start, ..a.clone() })).collect(),
        captions: p.captions.iter().filter_map(|c| place(c.scene_id.as_deref(), c.start, c.duration).map(|start| Caption { scene_id: Some(scene.id.clone()), start, ..c.clone() })).collect(),
        scenes: vec![Scene { rev: scene.rev.max(1), ..scene.clone() }], ..p.clone()
    }
}
/// The check page of a film is one file, so only one scene can be on it.
static PAGE: Mutex<()> = Mutex::new(());
/// Gives the drawing process a job and waits for the answer. It stays ready for a while, because more often follow.
pub fn ask(job: &Job) -> Res<Value> {
    // One at a time: the process has one page.
    let mut ready = READY.lock().unwrap_or_else(|e| e.into_inner());
    let r = (|| -> Res<Value> {
        if ready.0.is_none() { ready.0 = Some(Helper::start()?) }
        let Some(h) = ready.0.as_mut() else { return no("The drawing process did not start") };
        h.give(job)?;
        let Some(v) = h.hear(Duration::from_secs(90)) else { return no("The drawing process stopped") };
        if let Some(e) = v["error"].as_str() { return no(e) }
        Ok(v)
    })();
    ready.1 += 1;
    let mine = ready.1;
    if r.is_err() { ready.0 = None }
    drop(ready);
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(20));
        let mut r = READY.lock().unwrap_or_else(|e| e.into_inner());
        if r.1 == mine { r.0 = None }
    });
    r
}
/// The frames of a scene that the review looks at: the first, the moments the scene names itself, and the last.
pub fn review_frames(s: &Scene) -> Vec<(String, f64, String)> {
    let still = |i: usize| (format!("{:02}.jpg", crate::timing::still(s, i)), crate::timing::thumb_time(s.duration, 30.0, i), String::new());
    if s.sights.is_empty() { return [0, 3, 6, 9, 11].map(still).into() }
    let mut l: Vec<(String, f64, String)> = s.sights.iter().enumerate().map(|(i, x)| (format!("sight-{i}.jpg"), if s.show.is_none() && s.authored > 0.0 { x.at * (s.duration / s.authored) } else { crate::timing::seen_at(s, x.at) }, x.text.clone())).filter(|(_, t, _)| s.show.is_none() || (0.0..=s.duration).contains(t)).collect();
    l.sort_by(|a, b| a.1.total_cmp(&b.1));
    l.insert(0, still(0));
    // Few moments leave room for a look in between.
    if l.len() < 4 { l.push(still(7)); l[1..].sort_by(|a, b| a.1.total_cmp(&b.1)) }
    l.push(still(11));
    l
}
fn beside(files: &[PathBuf], out: &Path, rows: usize) {
    if let Some(d) = out.parent() { let _ = std::fs::create_dir_all(d); }
    let mut a: Vec<String> = ["-v", "error", "-y"].map(String::from).into();
    for f in files { a.extend(["-i".into(), text(f)]) }
    let across = files.len() / rows;
    let mut chain: String = (0..rows).map(|r| format!("{}hstack=inputs={across}[r{r}];", (0..across).map(|c| format!("[{}:v]", r * across + c)).collect::<String>())).collect();
    if rows > 1 { chain += &format!("{}vstack=inputs={rows}", (0..rows).map(|r| format!("[r{r}]")).collect::<String>()) } else { chain = chain.trim_end_matches("[r0];").to_string() }
    a.extend(["-filter_complex".into(), chain, "-q:v".into(), "3".into(), text(out)]);
    run(ffmpeg(), &a);
}
/// These moments of a scene side by side, for Claude to look at.
pub fn review_sheet(p: &Project, s: &Scene, out: &Path) {
    let dir = at(&p.id, &format!("previews/{}/r{}", s.id, s.rev));
    beside(&review_frames(s).into_iter().map(|(f, ..)| dir.join(f)).filter(|f| f.exists()).collect::<Vec<_>>(), out, 1);
}
/// How many cuts one sheet shows.
const CUTS: usize = 4;
/// The two sides of every cut, last frame on the left and first frame on the right, one cut in a row. Gives the sheets with the scenes on them.
pub fn cut_sheets(p: &Project, dir: &Path) -> Vec<(String, Vec<(String, String)>)> {
    let pairs: Vec<(&Scene, &Scene)> = p.scenes.windows(2).filter(|w| w[0].rev > 0 && w[1].rev > 0).map(|w| (&w[0], &w[1])).collect();
    pairs.chunks(CUTS).enumerate().map(|(i, l)| {
        let name = format!("cuts-{}.jpg", i + 1);
        let still = |s: &Scene, i: usize| at(&p.id, &format!("previews/{}/r{}/{:02}.jpg", s.id, s.rev, crate::timing::still(s, i)));
        beside(&l.iter().flat_map(|(a, b)| [still(a, 11), still(b, 0)]).collect::<Vec<_>>(), &dir.join(&name), l.len());
        (name, l.iter().map(|(a, b)| (a.id.clone(), b.id.clone())).collect())
    }).collect()
}
