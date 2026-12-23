//! Where films and exported videos are kept, and moving films somewhere else without ever putting them at risk.
use crate::bus;
use crate::fail::{Res, no};
use crate::files::{can_write, disk_of, free_at, log, names, read_json, remove, size_of, standing, text, tidy};
use crate::model::is_project_id;
use crate::settings::{Settings, save_one, settings, user_dir, usual};
use crate::store::forget;
use crate::words::NAME;
use serde::Serialize;
use serde_json::{Value, json};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU8, Ordering::SeqCst};
use std::time::{Duration, Instant};

/// Copying a little less than the whole disk keeps the computer usable.
const SPARE: f64 = 200e6;
const GONE: &str = "This folder cannot be reached. If it is on a drive, connect the drive, or choose another folder.";
fn real(p: &Path) -> PathBuf { fs::canonicalize(p).unwrap_or_else(|_| tidy(p)) }
fn within(dir: &Path, root: &Path) -> bool { real(dir).starts_with(real(root)) }
pub fn films_in(dir: &Path) -> Vec<String> { names(dir).into_iter().filter(|n| is_project_id(n) && dir.join(n).join("project.json").exists()).collect() }
fn chosen(s: &Settings, what: &str) -> PathBuf { PathBuf::from(if what == "projectsDir" { &s.projects_dir } else { &s.export_dir }) }
pub fn now_at(what: &str) -> PathBuf { chosen(&settings(), what) }
fn usual_at(what: &str) -> PathBuf { chosen(&usual(), what) }

/// Why a folder cannot be used right now, in words for the person. The usual folder is made when it is first needed.
/// Any other folder that is missing is on a drive that is not there.
pub fn trouble(what: &str) -> Option<String> {
    let dir = now_at(what);
    if !dir.exists() { return (dir != usual_at(what)).then(|| GONE.into()) }
    can_write(&dir).err().map(|_| "The studio is not allowed to write in this folder.".into())
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Place { pub dir: String, pub usual: bool, pub problem: Option<String>, pub free: Option<f64>, pub films: usize }
pub fn place(what: &str) -> Place {
    let dir = now_at(what);
    let problem = trouble(what);
    Place { usual: dir == usual_at(what), free: if problem.is_some() { None } else { free_at(&dir) }, films: if what == "projectsDir" { films_in(&dir).len() } else { 0 }, dir: text(&dir), problem }
}

// ---- choosing --------------------------------------------------------------------------
/// Folders the person picked in the system's own window. Nothing else can be switched to.
static OFFERED: Mutex<Vec<PathBuf>> = Mutex::new(Vec::new());
pub fn offer(what: &str, picked: &Path) -> Res<Value> {
    let mut dir = tidy(picked);
    let now = now_at(what);
    let films = what == "projectsDir";
    if films {
        if dir.join("project.json").exists() { return no("That folder is one film. Choose the folder that should hold all of them.") }
        if real(&dir) != real(&now) && within(&dir, &now) { return no("That folder is inside your films folder. Choose one outside it.") }
        // Films are many folders. Among other files they get a folder of their own.
        let others = names(&dir).iter().any(|f| !f.starts_with('.') && f != "lost+found" && f != "System Volume Information");
        if dir != usual_at(what) && real(&dir) != real(&now) && others && films_in(&dir).is_empty() { dir = dir.join(format!("{NAME} films")) }
    }
    let program = std::env::current_exe().ok().and_then(|e| e.parent().map(Path::to_path_buf)).unwrap_or_default();
    if within(&dir, &user_dir("")) || within(&dir, &program) { return no("That folder belongs to the app itself. Choose another one.") }
    if dir != usual_at(what) || dir.exists() { can_write(&standing(&dir))? }
    OFFERED.lock().unwrap_or_else(|e| e.into_inner()).push(dir.clone());
    let mine = if films { films_in(&now) } else { vec![] };
    let bytes: f64 = mine.iter().map(|f| size_of(&now.join(f), &|_| true)).sum();
    let same_disk = disk_of(&now) == disk_of(&dir);
    let free = free_at(&dir);
    Ok(json!({"dir": text(&dir), "usual": dir == usual_at(what), "problem": null, "free": free, "films": if films { films_in(&dir).len() } else { 0 }, "same": real(&dir) == real(&now), "moving": mine.len(), "bytes": bytes, "sameDisk": same_disk, "room": same_disk || free.is_none_or(|f| f > bytes + SPARE)}))
}

// ---- moving ------------------------------------------------------------------------------
/// 0 nothing, 1 moving, 2 asked to stop.
static MOVING: AtomicU8 = AtomicU8::new(0);
pub fn is_moving() -> bool { MOVING.load(SeqCst) != 0 }
pub fn stop_moving() { let _ = MOVING.compare_exchange(1, 2, SeqCst, SeqCst); }
fn stopped() -> bool { MOVING.load(SeqCst) == 2 }

pub fn switch(what: &str, dir: &str, bring: bool) -> Res<Value> {
    let to = PathBuf::from(dir);
    if !OFFERED.lock().unwrap_or_else(|e| e.into_inner()).contains(&to) { return no("Choose the folder again") }
    if is_moving() { return no("Your films are already being moved") }
    let from = now_at(what);
    fs::create_dir_all(&to)?;
    let done = |s: Settings, moved: usize, stayed: usize| Ok(json!({"settings": s, "moved": moved, "stayed": stayed}));
    if what == "exportDir" || real(&to) == real(&from) { return done(save_one(what, dir)?, 0, 0) }
    if !bring { let s = save_one("projectsDir", dir)?; forget(None); return done(s, 0, films_in(&from).len()) }
    if MOVING.compare_exchange(0, 1, SeqCst, SeqCst).is_err() { return no("Your films are already being moved") }
    let all = films_in(&from);
    let (stay, go): (Vec<String>, Vec<String>) = all.into_iter().partition(|f| to.join(f).exists());
    let r = if disk_of(&from) == disk_of(&to) && std::env::var_os("REEL_FAR_DISK").is_none() { shift(&from, &to, &go) } else { carry(&from, &to, &go) };
    MOVING.store(0, SeqCst);
    bus::send("storage.move", Value::Null);
    r?;
    forget(Some(&stay));
    log(format!("Moved {} films to another folder", go.len()));
    done(settings(), go.len(), stay.len())
}
/// On the same disk a film only changes its address. If one cannot, all go back.
fn shift(from: &Path, to: &Path, films: &[String]) -> Res {
    let mut done: Vec<&String> = vec![];
    let r: Res = (|| { for f in films { fs::rename(from.join(f), to.join(f))?; done.push(f) } save_one("projectsDir", text(to)).map(|_| ()) })();
    if let Err(e) = r {
        for f in done { let _ = fs::rename(to.join(f), from.join(f)); }
        return no(format!("Your films are still where they were. {e}"));
    }
    Ok(())
}
struct Carry { done: f64, total: f64, told: Option<Instant> }
impl Carry {
    fn tell(&mut self, name: &str, now: bool) {
        if now || self.told.is_none_or(|t| t.elapsed() > Duration::from_millis(120)) { self.told = Some(Instant::now()); bus::send("storage.move", json!({"done": self.done, "total": self.total, "name": name})) }
    }
    fn copy(&mut self, a: &Path, b: &Path, name: &str) -> Res {
        fs::create_dir_all(b)?;
        for e in fs::read_dir(a)?.flatten() {
            if stopped() { return no("Stopped") }
            let (x, y, kind) = (e.path(), b.join(e.file_name()), e.file_type()?);
            if kind.is_dir() { self.copy(&x, &y, name)? } else if kind.is_file() {
                fs::copy(&x, &y)?;
                let f = fs::OpenOptions::new().write(true).open(&y)?;
                f.sync_all()?;
                let s = fs::metadata(&x)?;
                if s.len() != fs::metadata(&y)?.len() { return no(format!("{} did not arrive whole", e.file_name().to_string_lossy())) }
                if let Ok(t) = s.modified() { let _ = f.set_modified(t); }
                self.done += s.len() as f64;
                self.tell(name, false);
            }
        }
        Ok(())
    }
}
/// To another disk: copy everything, compare, switch, and only then remove the originals.
fn carry(from: &Path, to: &Path, films: &[String]) -> Res {
    let total: f64 = films.iter().map(|f| size_of(&from.join(f), &|_| true)).sum();
    if free_at(to).is_some_and(|f| f < total + SPARE) { return no("There is not enough room in that folder. Your films are still where they were.") }
    let hall = to.join(".arriving");
    let mut landed: Vec<&String> = vec![];
    let r: Res = (|| {
        remove(&hall);
        let mut c = Carry { done: 0.0, total, told: None };
        for f in films {
            let name = read_json(&from.join(f).join("project.json")).ok().and_then(|v| v["name"].as_str().map(String::from)).unwrap_or("a film".into());
            c.tell(&name, true);
            c.copy(&from.join(f), &hall.join(f), &name)?;
        }
        if stopped() { return no("Stopped") }
        for f in films { fs::rename(hall.join(f), to.join(f))?; landed.push(f) }
        save_one("projectsDir", text(to)).map(|_| ())
    })();
    let halted = stopped();
    if r.is_err() { for f in landed { remove(&to.join(f)) } }
    remove(&hall);
    if let Err(e) = r { return no(format!("{} They are still where they were.", if halted { "Stopped.".into() } else { format!("The films could not be moved: {e}.") })) }
    for f in films { if let Err(e) = fs::remove_dir_all(from.join(f)) { log(format!("An old copy could not be removed: {e}")) } }
    Ok(())
}
