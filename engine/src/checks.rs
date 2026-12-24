//! Tries every scene out before it joins the film. The drawing itself happens in a process of its own, kept ready for a while.
use crate::draw::Job;
use crate::fail::{Res, no};
use crate::files::{now, text, write};
use crate::film::{origin, page};
use crate::js::{json as js_json, num};
use crate::lint;
use crate::model::{Project, Scene, Word};
use crate::run::{command, ffmpeg, kill_tree, run};
use crate::store::at;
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
pub struct Seen { pub errors: Vec<String>, pub warnings: Vec<String>, pub hits: Vec<Word> }
/// Loads one scene on its own, draws twelve frames of it, and reports what is wrong with them.
pub fn inspect(p: &Project, scene: &Scene, html: &str, out: &Path) -> Seen {
    let errors = lint::problems(&scene.id, html);
    if !errors.is_empty() { return Seen { errors, ..Seen::default() } }
    let r = (|| -> Res<Seen> {
        let _one = PAGE.lock().unwrap_or_else(|e| e.into_inner());
        let trial = Project { scenes: vec![Scene { rev: scene.rev.max(1), ..scene.clone() }], ..p.clone() };
        write(&at(&p.id, "film-check.html"), page(&trial, &[(scene.id.clone(), html.to_string())].into_iter().collect(), 1.0))?;
        let v = ask(&Job::Inspect { url: format!("{}/film-check.html?solo={}&export&v={}", origin(&format!("p-{}", p.id)), scene.id, num(now())), scene: scene.id.clone(), width: p.width, height: p.height, duration: scene.duration, fps: p.fps, kinetic: p.brief.style == "kinetic-type", out: out.to_path_buf() })?;
        let l = |k: &str| v[k].as_array().map(|a| a.iter().filter_map(Value::as_str).map(String::from).collect()).unwrap_or_default();
        Ok(Seen { errors: l("errors"), warnings: l("warnings"), hits: serde_json::from_value(v["hits"].clone()).unwrap_or_default() })
    })();
    r.unwrap_or_else(|e| Seen { errors: vec![e.to_string()], ..Seen::default() })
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
/// Five moments of a scene side by side, for Claude to look at.
pub fn review_sheet(p: &Project, s: &Scene, out: &Path) {
    let dir = at(&p.id, &format!("previews/{}/r{}", s.id, s.rev));
    if let Some(d) = out.parent() { let _ = std::fs::create_dir_all(d); }
    let mut a: Vec<String> = ["-v", "error", "-y"].map(String::from).into();
    for i in [0, 3, 6, 9, 11] { a.extend(["-i".into(), text(&dir.join(format!("{i:02}.jpg")))]) }
    a.extend(["-filter_complex", "hstack=inputs=5", "-q:v", "3"].map(String::from));
    a.push(text(out));
    run(ffmpeg(), &a);
}
