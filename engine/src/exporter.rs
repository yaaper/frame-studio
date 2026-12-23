//! Turns a film into an MP4. The frames are shared between drawing processes, joined, given their sound, and checked.
use crate::bus;
use crate::checks::{Helper, end};
use crate::draw::Job;
use crate::fail::{Fail, Res, no};
use crate::files::{inside, log, now, remove, text, write};
use crate::film::{mix_list, origin, page};
use crate::js::{fixed, head, num, round, tail};
use crate::mix::{arguments, out_size};
use crate::model::Project;
use crate::run::{command, ffmpeg, ffprobe, finish, run};
use crate::settings::settings;
use crate::store::{self, at, sources};
use crate::timing::{clock, total};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::SeqCst};
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant, SystemTime};

#[derive(Clone, Debug, Deserialize)]
pub struct Options { pub height: f64, pub fps: f64, pub quality: String, pub shape: String, pub sound: bool, pub dir: String, pub name: String }
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct State { pub project_id: String, pub stage: String, pub frame: u32, pub frames: u32, pub elapsed: f64, pub eta: Option<f64>, pub file: Option<String>, pub bytes: Option<f64>, pub seconds: Option<f64>, pub checks: Vec<String>, pub error: Option<String> }
static LAST: Mutex<Option<State>> = Mutex::new(None);
static ON: AtomicBool = AtomicBool::new(false);
static CANCEL: AtomicBool = AtomicBool::new(false);
static KIDS: LazyLock<Mutex<HashSet<u32>>> = LazyLock::new(Mutex::default);
pub fn last() -> Option<State> { LAST.lock().unwrap_or_else(|e| e.into_inner()).clone() }
pub fn is_exporting() -> bool { ON.load(SeqCst) }
pub fn cancel() { if is_exporting() { CANCEL.store(true, SeqCst); for k in KIDS.lock().unwrap_or_else(|e| e.into_inner()).iter() { end(*k) } } }
fn kid(pid: u32, on: bool) { let mut k = KIDS.lock().unwrap_or_else(|e| e.into_inner()); if on { k.insert(pid); } else { k.remove(&pid); } }
fn ok() -> Res { if CANCEL.load(SeqCst) { Err(Fail::Stop) } else { Ok(()) } }

/// Everything that would make a finished file wrong, found before a single frame is drawn.
pub fn preflight(p: &Project) -> Vec<String> {
    let mut out = vec![];
    if p.scenes.is_empty() { out.push("There are no scenes yet".into()) }
    let have = sources(p);
    for s in &p.scenes { if s.rev == 0 { out.push(format!("“{}” has not been drawn yet", s.name)) } else if !have.contains_key(&s.id) { out.push(format!("The files for “{}” are missing", s.name)) } }
    let mut need: Vec<String> = mix_list(p).into_iter().map(|c| c.file).chain(p.layers.iter().filter_map(|l| l.file.clone())).collect();
    need.sort();
    need.dedup();
    for f in need { if inside(&at(&p.id, ""), &f).is_none_or(|x| !x.exists()) { out.push(format!("Missing file: {}", crate::files::base_name(&f))) } }
    out
}
/// An export that was cut off by a crash or a power cut leaves its parts behind. A day later nobody needs them.
fn clear_abandoned() {
    for e in fs::read_dir(std::env::temp_dir()).into_iter().flatten().flatten() {
        if !e.file_name().to_string_lossy().starts_with("reel-export-") { continue }
        let Ok(m) = fs::symlink_metadata(e.path()) else { continue };
        #[cfg(unix)]
        // SAFETY: asks for this user's number and changes nothing.
        let ours = std::os::unix::fs::MetadataExt::uid(&m) == unsafe { libc::getuid() };
        #[cfg(windows)]
        let ours = true;
        if ours && m.is_dir() && m.modified().ok().and_then(|t| SystemTime::now().duration_since(t).ok()).is_some_and(|d| d > Duration::from_secs(86400)) { remove(&e.path()) }
    }
}
fn encoder(args: &[String], what: &str) -> Res<String> {
    ok()?;
    let mut c = command(ffmpeg()).args(args).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::piped()).spawn().map_err(|e| format!("{what} failed. {e}"))?;
    let pid = c.id();
    kid(pid, true);
    let mut said = String::new();
    if let Some(mut e) = c.stderr.take() { let mut b = vec![]; let _ = std::io::Read::read_to_end(&mut e, &mut b); said = String::from_utf8_lossy(&b).into_owned() }
    let good = c.wait().is_ok_and(|s| s.success());
    kid(pid, false);
    ok()?;
    if good { Ok(said) } else { no(format!("{what} failed. {}", tail(said.trim(), 300))) }
}
fn strings(a: &[&str]) -> Vec<String> { a.iter().map(|s| s.to_string()).collect() }
/// The last number a pattern finds.
fn reading(re: &str, s: &str) -> Option<f64> { Regex::new(re).ok()?.captures_iter(s).last()?.get(1)?.as_str().parse().ok() }

struct Work { id: String, frames: u32, began: Instant, drawing: Mutex<Option<Instant>>, drawn: Vec<AtomicU32> }
impl Work {
    fn push(&self, f: impl FnOnce(&mut State)) {
        let mut l = LAST.lock().unwrap_or_else(|e| e.into_inner());
        let Some(s) = l.as_mut() else { return };
        s.frame = self.drawn.iter().map(|d| d.load(SeqCst)).sum();
        s.elapsed = self.began.elapsed().as_secs_f64();
        let spent = self.drawing.lock().unwrap_or_else(|e| e.into_inner()).map_or(0.0, |t| t.elapsed().as_secs_f64());
        s.eta = (s.stage == "drawing" && s.frame > 20).then(|| spent / f64::from(s.frame) * f64::from(self.frames.saturating_sub(s.frame)));
        f(s);
        bus::send("export.state", &*s);
    }
}
/// Claims the one place there is for an export. Everything that can be refused is refused here, at once.
pub fn begin(id: &str, o: &Options) -> Res<Project> {
    if is_exporting() { return no("An export is already running") }
    let p = Project { fps: o.fps, ..store::project(id)? };
    let stop = preflight(&p);
    if !stop.is_empty() { return no(stop[..stop.len().min(3)].join(". ")) }
    if ON.swap(true, SeqCst) { return no("An export is already running") }
    CANCEL.store(false, SeqCst);
    Ok(p)
}
/// Draws and writes the film that `begin` prepared.
pub fn export(p: Project, o: Options) {
    let frames = round(total(&p) * o.fps) as u32;
    let parts = (settings().workers as u32).min(frames.div_ceil(60)).max(1);
    let w = Work { id: p.id.clone(), frames, began: Instant::now(), drawing: Mutex::new(None), drawn: (0..parts).map(|_| AtomicU32::new(0)).collect() };
    *LAST.lock().unwrap_or_else(|e| e.into_inner()) = Some(State { project_id: p.id.clone(), stage: "preparing".into(), frame: 0, frames, elapsed: 0.0, eta: None, file: None, bytes: None, seconds: None, checks: vec![], error: None });
    w.push(|_| {});
    clear_abandoned();
    let tmp = std::env::temp_dir().join(format!("reel-export-{}", crate::files::uid(3)));
    let over = AtomicBool::new(false);
    let r = std::thread::scope(|s| {
        s.spawn(|| while !over.load(SeqCst) { std::thread::sleep(Duration::from_millis(100)); static N: AtomicU32 = AtomicU32::new(0); if N.fetch_add(1, SeqCst) % 4 == 3 && !over.load(SeqCst) { w.push(|_| {}) } });
        let r = fs::create_dir_all(&tmp).map_err(Fail::from).and_then(|_| make(&p, &o, &w, &tmp));
        over.store(true, SeqCst);
        if r.is_err() { for k in KIDS.lock().unwrap_or_else(|e| e.into_inner()).iter() { end(*k) } }
        r
    });
    remove(&at(&w.id, "film-export.html"));
    for _ in 0..5 { if fs::remove_dir_all(&tmp).is_ok() || !tmp.exists() { break } std::thread::sleep(Duration::from_millis(300)) }
    let stopped = CANCEL.load(SeqCst) || matches!(r, Err(Fail::Stop));
    if let Err(e) = &r { if !stopped { log(format!("Export failed: {e}")) } }
    // The place is free again before the window hears about it, so the next export can start right away.
    w.push(|s| {
        s.eta = None;
        match r {
            Ok(d) => { s.stage = "done".into(); s.frame = w.frames; s.file = Some(d.file); s.bytes = Some(d.bytes); s.seconds = d.seconds; s.checks = d.checks }
            Err(e) => { s.stage = if stopped { "cancelled" } else { "failed" }.into(); s.error = (!stopped).then(|| e.to_string()) }
        }
        ON.store(false, SeqCst);
    });
}
/// A finished file, and what was measured in it.
struct Done { file: String, bytes: f64, seconds: Option<f64>, checks: Vec<String> }
fn draw_part(job: &Job, i: usize, w: &Work) -> Res {
    let mut h = Helper::start()?;
    kid(h.pid(), true);
    h.give(job)?;
    let r = loop {
        match h.hear(Duration::from_secs(60)) {
            None => break if CANCEL.load(SeqCst) { Err(Fail::Stop) } else { no("Drawing stopped early.") },
            Some(v) => {
                if let Some(n) = v["frame"].as_u64() { w.drawn[i].store(n as u32, SeqCst) }
                if v["done"] == true { break Ok(()) }
                if let Some(e) = v["error"].as_str() { break if CANCEL.load(SeqCst) { Err(Fail::Stop) } else { no(e) } }
            }
        }
    };
    kid(h.pid(), false);
    r
}
fn make(p: &Project, o: &Options, w: &Work, tmp: &Path) -> Res<Done> {
    let length = total(p);
    // A page of its own, so edits made during the export cannot change the film halfway through.
    write(&at(&p.id, "film-export.html"), page(p, &sources(p), 1.0))?;
    let size = out_size(p.width, p.height, o.height, &o.shape);
    let (crf, preset) = match o.quality.as_str() { "draft" => (27, "veryfast"), "best" => (15, "medium"), _ => (19, "veryfast") };
    *w.drawing.lock().unwrap_or_else(|e| e.into_inner()) = Some(Instant::now());
    w.push(|s| s.stage = "drawing".into());
    let n = w.drawn.len() as u32;
    let files: Vec<PathBuf> = (0..n).map(|i| tmp.join(format!("part-{i}.mp4"))).collect();
    let url = format!("{}/film-export.html?export&v={}", origin(&format!("p-{}", p.id)), num(now()));
    std::thread::scope(|s| -> Res {
        let all: Vec<_> = files.iter().enumerate().map(|(i, file)| {
            let first = (i as u64 * u64::from(w.frames) / u64::from(n)) as u32;
            let count = ((i as u64 + 1) * u64::from(w.frames) / u64::from(n)) as u32 - first;
            let job = Job::Export { url: url.clone(), width: p.width, height: p.height, out: size, fps: o.fps, first, count, file: file.clone(), crf, preset: preset.into() };
            s.spawn(move || draw_part(&job, i, w))
        }).collect();
        let mut r = Ok(());
        for t in all { let one = t.join().unwrap_or_else(|_| no("Drawing stopped early.")); if r.is_ok() && one.is_err() { for k in KIDS.lock().unwrap_or_else(|e| e.into_inner()).iter() { end(*k) } r = one } }
        r
    })?;
    ok()?;
    w.push(|s| { s.stage = "sound".into(); s.eta = None });
    let clips = if o.sound { mix_list(p) } else { vec![] };
    let mut checks: Vec<String> = vec![];
    let mut sound: Vec<String> = vec![];
    if !clips.is_empty() {
        let wav = tmp.join("mix.wav");
        encoder(&arguments(&clips, &at(&p.id, ""), length, &wav), "Mixing the sound")?;
        let meter = encoder(&strings(&["-hide_banner", "-nostats", "-i", &text(&wav), "-af", "ebur128=peak=true", "-f", "null", "-"]), "Measuring the sound")?;
        let loud = reading(r"I:\s+(-?[\d.]+) LUFS", &meter).unwrap_or(-70.0);
        let peak = reading(r"Peak:\s+(-?[\d.]+) dBFS", &meter).unwrap_or(-99.0);
        // One steady gain for the whole film. Quiet scenes stay quiet next to loud ones.
        let gain = if p.normalize && loud > -60.0 { (-14.0 - loud).clamp(-14.0, 14.0) } else { 0.0 };
        checks.push(if p.normalize { format!("Loudness set to −14 LUFS ({}{} dB)", if gain >= 0.0 { "+" } else { "−" }, fixed(gain.abs(), 1)) } else { format!("Loudness {} LUFS, left as mixed", fixed(loud, 1)) });
        if peak + gain > -1.0 { checks.push("Peaks above −1 dB were limited, so nothing clips".into()) }
        sound = strings(&["-i", &text(&wav), "-af", &format!("volume={}dB,alimiter=limit=0.891:level=false", fixed(gain, 2)), "-c:a", "aac", "-b:a", if o.quality == "draft" { "128k" } else { "192k" }, "-ar", "48000"]);
    }
    w.push(|s| s.stage = "finishing".into());
    let listing = tmp.join("parts.txt");
    fs::write(&listing, files.iter().map(|f| format!("file '{}'", text(f).replace('\\', "/"))).collect::<Vec<_>>().join("\n"))?;
    let dir = PathBuf::from(&o.dir);
    fs::create_dir_all(&dir)?;
    let clean: String = o.name.chars().filter(|c| !"<>:\"/\\|?*".contains(*c) && *c >= ' ').collect();
    let clean = head(clean.trim_start_matches('.').trim(), 80);
    let clean = if clean.is_empty() { "film".to_string() } else { clean };
    let mut file = dir.join(format!("{clean}.mp4"));
    let mut k = 2;
    while file.exists() { file = dir.join(format!("{clean} {k}.mp4")); k += 1 }
    let half = dir.join(format!(".{}.part", crate::files::base_name(&text(&file))));
    let r = finish_file(p, o, w, &listing, &sound, !clips.is_empty(), size, length, &half, &file, checks);
    if half.exists() { remove(&half) }
    r
}
#[allow(clippy::too_many_arguments)]
fn finish_file(p: &Project, _o: &Options, w: &Work, listing: &Path, sound: &[String], loud: bool, size: (f64, f64), length: f64, half: &Path, file: &Path, mut checks: Vec<String>) -> Res<Done> {
    let mut a = strings(&["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", &text(listing)]);
    a.extend_from_slice(sound);
    a.extend(strings(&["-c:v", "copy", "-movflags", "+faststart", "-metadata", &format!("title={}", p.name), "-f", "mp4", &text(half)]));
    encoder(&a, "Writing the file")?;
    let probe = run(ffprobe(), &["-v", "error", "-count_packets", "-show_entries", "stream=codec_type,width,height,nb_read_packets:format=duration", "-of", "json", &text(half)]);
    let info: Value = serde_json::from_slice(&probe.out)?;
    let streams = info["streams"].as_array().cloned().unwrap_or_default();
    let v = streams.iter().find(|s| s["codec_type"] == "video").cloned().unwrap_or_default();
    let got = v["nb_read_packets"].as_str().and_then(|n| n.parse::<u32>().ok()).unwrap_or(0);
    if got != w.frames { return no(format!("The file has {got} frames and should have {}", w.frames)) }
    let real = (v["width"].as_f64().unwrap_or(0.0), v["height"].as_f64().unwrap_or(0.0));
    if real != size { return no(format!("The file is {} × {} and should be {} × {}", num(real.0), num(real.1), num(size.0), num(size.1))) }
    checks.insert(0, format!("{} × {}, {got} of {} frames", num(size.0), num(size.1), w.frames));
    if loud && !streams.iter().any(|s| s["codec_type"] == "audio") { return no("The sound is missing from the file") }
    let black = encoder(&strings(&["-hide_banner", "-nostats", "-i", &text(half), "-vf", "scale=160:-2,blackdetect=d=0.8:pic_th=0.995", "-an", "-f", "null", "-"]), "Checking the picture")?;
    static GAP: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"black_start:([\d.]+) black_end:([\d.]+)").unwrap());
    let gaps: Vec<String> = GAP.captures_iter(&black).filter_map(|c| Some((c[1].parse::<f64>().ok()?, c[2].parse::<f64>().ok()?))).filter(|(_, b)| *b < length - 0.2).map(|(a, _)| clock(a)).collect();
    checks.push(if gaps.is_empty() { "No empty stretches in the picture".into() } else { format!("Black picture around {}. Worth a look.", gaps.join(", ")) });
    fs::rename(half, file)?;
    let bytes = fs::metadata(file).map_or(0.0, |m| m.len() as f64);
    let seconds = info["format"]["duration"].as_str().and_then(|d| d.parse().ok());
    log(format!("Exported {} frames in {} s", w.frames, fixed(w.began.elapsed().as_secs_f64(), 1)));
    Ok(Done { file: text(file), bytes, seconds, checks })
}
/// Whether the encoder can be used, and which one it is.
pub fn encoder_version() -> Result<String, String> {
    let mut c = command(ffmpeg());
    c.arg("-version");
    let r = finish(c, "", 20);
    if r.code != 0 { return Err("ffmpeg was not found. Install it to export films.".into()) }
    Ok(Regex::new(r"version (\S+)").ok().and_then(|re| re.captures(&r.text()).map(|c| c[1].to_string())).unwrap_or("found".into()))
}
