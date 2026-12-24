//! Starting other programs, and stopping them together with everything they started.
use std::io::{Read, Write};
use std::path::Path;
use std::process::{Child, Command, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

pub struct Done { pub code: i32, pub out: Vec<u8>, pub err: String }
impl Done { pub fn text(&self) -> String { String::from_utf8_lossy(&self.out).into_owned() } }

/// A program in a group of its own, without a window of its own.
pub fn command(bin: impl AsRef<std::ffi::OsStr>) -> Command {
    let mut c = Command::new(bin);
    #[cfg(unix)]
    { use std::os::unix::process::CommandExt; c.process_group(0); }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    c
}
pub fn kill_tree(pid: u32) {
    #[cfg(unix)]
    {
        // SAFETY: signals only go to the group this app started.
        unsafe { libc::kill(-(pid as i32), libc::SIGTERM); }
        std::thread::spawn(move || { std::thread::sleep(Duration::from_millis(2500)); unsafe { libc::kill(-(pid as i32), libc::SIGKILL); } });
    }
    #[cfg(windows)]
    { let _ = command("taskkill").args(["/pid", &pid.to_string(), "/T", "/F"]).stdout(Stdio::null()).stderr(Stdio::null()).status(); }
}
fn drain(mut r: impl Read + Send + 'static) -> mpsc::Receiver<Vec<u8>> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || { let mut b = vec![]; let _ = r.read_to_end(&mut b); let _ = tx.send(b); });
    rx
}
pub fn wait(c: &mut Child, limit: Duration) -> Option<i32> { wait_unless(c, limit, || false) }
fn wait_unless(c: &mut Child, limit: Duration, stopped: impl Fn() -> bool) -> Option<i32> {
    let end = Instant::now() + limit;
    let mut nap = 1;
    loop {
        match c.try_wait() { Ok(Some(s)) => return Some(s.code().unwrap_or(1)), Err(_) => return Some(1), Ok(None) => {} }
        if Instant::now() > end || stopped() { return None }
        std::thread::sleep(Duration::from_millis(nap));
        nap = (nap * 2).min(20);
    }
}
/// Runs a program to its end and keeps what it said.
pub fn finish(c: Command, input: &str, seconds: u64) -> Done { finish_unless(c, input, seconds, || false) }
/// The same, for work that the person can stop.
pub fn finish_unless(mut c: Command, input: &str, seconds: u64, stopped: impl Fn() -> bool) -> Done {
    c.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut p = match c.spawn() { Ok(p) => p, Err(e) => return Done { code: 1, out: vec![], err: e.to_string() } };
    let (Some(out), Some(err)) = (p.stdout.take(), p.stderr.take()) else { return Done { code: 1, out: vec![], err: "No output".into() } };
    let (out, err) = (drain(out), drain(err));
    if let Some(mut i) = p.stdin.take() { let t = input.as_bytes().to_vec(); std::thread::spawn(move || { let _ = i.write_all(&t); }); }
    let code = wait_unless(&mut p, Duration::from_secs(seconds), stopped).unwrap_or_else(|| { kill_tree(p.id()); let _ = p.wait(); 1 });
    let grab = |r: mpsc::Receiver<Vec<u8>>| r.recv_timeout(Duration::from_secs(3)).unwrap_or_default();
    Done { code, out: grab(out), err: String::from_utf8_lossy(&grab(err)).into_owned() }
}
pub fn run(bin: impl AsRef<std::ffi::OsStr>, args: &[impl AsRef<std::ffi::OsStr>]) -> Done { let mut c = command(bin); c.args(args); finish(c, "", 60) }
pub fn ffmpeg() -> String { std::env::var("REEL_FFMPEG").unwrap_or_else(|_| "ffmpeg".into()) }
pub fn ffprobe() -> String { std::env::var("REEL_FFPROBE").unwrap_or_else(|_| "ffprobe".into()) }
/// The length of a sound in seconds, or nothing when there is no sound in the file.
pub fn sound_length(file: &Path) -> f64 {
    let f = file.to_string_lossy();
    let r = run(ffprobe(), &["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_type:format=duration", "-of", "json", &f]);
    let j: serde_json::Value = serde_json::from_slice(&r.out).unwrap_or_default();
    let d = j["format"]["duration"].as_str().and_then(|d| d.parse::<f64>().ok()).unwrap_or(0.0);
    if j["streams"].as_array().is_some_and(|s| !s.is_empty()) && d.is_finite() && d > 0.0 { d } else { 0.0 }
}
