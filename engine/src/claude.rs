//! Runs the person's own Claude Code program, unmodified and with its own sign-in. The studio never sees any credentials.
use crate::agent::{Event, Reader};
use crate::fail::Res;
use crate::files::{log, now, remove, text, uid};
use crate::js::{head, tail};
use crate::run::{command, finish, kill_tree};
use crate::settings::{resources, settings};
use regex::Regex;
use serde::Serialize;
use serde_json::{Value, json};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering::SeqCst};
use std::sync::{Arc, Mutex, mpsc};
use std::time::Duration;

/// File tools only, confined to the folder of the film. No shell, no web.
const TOOLS: &str = "Read,Write,Edit,Glob,Grep,Skill";
/// Claude says something every few seconds, even while thinking. Minutes of silence mean it is stuck.
const SILENCE: Duration = Duration::from_secs(300);
const NEEDS: &[&str] = &["--restricted", "--output-format", "--plugin-dir", "--tools", "--permission-prompts"];

#[derive(Clone, Debug, Serialize)]
pub struct Status { pub state: &'static str, pub path: Option<String>, pub version: Option<String>, pub plan: Option<String>, pub detail: String, pub tested: Option<f64> }
static TESTED: Mutex<Option<f64>> = Mutex::new(None);
fn status(state: &'static str, path: Option<&Path>, version: Option<String>, detail: impl Into<String>) -> Status {
    Status { state, path: path.map(text), version, plan: None, detail: detail.into(), tested: *TESTED.lock().unwrap_or_else(|e| e.into_inner()) }
}
fn program(bin: &Path) -> Command {
    let mut c = command(bin);
    // The studio starts its own session even when it was launched from inside another one.
    c.env_remove("CLAUDECODE").env_remove("CLAUDE_CODE_ENTRYPOINT");
    c
}
#[cfg(unix)]
fn can_run(f: &Path) -> bool { use std::os::unix::fs::PermissionsExt; std::fs::metadata(f).is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0) }
#[cfg(windows)]
fn can_run(f: &Path) -> bool { f.is_file() }
pub fn find() -> Option<PathBuf> {
    let own = settings().claude_path;
    if !own.is_empty() { return Some(PathBuf::from(own)).filter(|f| can_run(f)) }
    let names: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
    let home = dirs::home_dir().unwrap_or_default();
    let mut places: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    places.extend([home.join(".local/bin"), home.join(".claude/local"), "/usr/local/bin".into(), "/opt/homebrew/bin".into()]);
    places.iter().filter(|d| !d.as_os_str().is_empty()).flat_map(|d| names.iter().map(move |n| d.join(n))).find(|f| can_run(f))
}
pub fn check() -> Status {
    let Some(bin) = find() else { return status("missing", None, None, "Claude Code was not found on this computer. Install it, or point to it in Settings.") };
    let ask = |args: &'static [&'static str]| { let mut c = program(&bin); c.args(args); std::thread::spawn(move || finish(c, "", 20)) };
    let all = [ask(&["--version"]), ask(&["--help"]), ask(&["auth", "status"])].map(|t| t.join().ok());
    let [Some(v), Some(help), Some(auth)] = all else { return status("error", Some(&bin), None, "Claude Code did not answer.") };
    let version = Regex::new(r"\d+\.\d+\.\d+").ok().and_then(|r| r.find(&v.text()).map(|m| m.as_str().to_string()));
    if version.is_none() { let why = head(&v.err, 200); return status("error", Some(&bin), None, if why.is_empty() { "Claude Code did not answer.".to_string() } else { why }) }
    let told = help.text();
    if NEEDS.iter().any(|f| !told.contains(f)) { return status("outdated", Some(&bin), version, "This version of Claude Code is too old for the studio. Update it with “claude update”.") }
    let Ok(a) = serde_json::from_slice::<Value>(&auth.out) else { return status("error", Some(&bin), version, "Could not read the sign-in state from Claude Code.") };
    if a["loggedIn"] != true { return status("signed-out", Some(&bin), version, "Claude Code is installed but nobody is signed in.") }
    Status { plan: a["subscriptionType"].as_str().or(a["authMethod"].as_str()).map(String::from), ..status("ready", Some(&bin), version, "Signed in through Claude Code.") }
}

/// A run that can be stopped from outside.
#[derive(Clone, Default)]
pub struct Handle { pid: Arc<AtomicU32>, cancelled: Arc<AtomicBool> }
impl Handle {
    pub fn cancel(&self) { self.cancelled.store(true, SeqCst); let p = self.pid.load(SeqCst); if p != 0 { kill_tree(p) } }
    pub fn is_cancelled(&self) -> bool { self.cancelled.load(SeqCst) }
}
pub struct Outcome { pub ok: bool, pub text: String, pub session: Option<String>, pub reason: &'static str, pub denied: Vec<String> }
pub fn run(cwd: &Path, prompt: &str, session: Option<&str>, stop: &Handle, mut on_event: impl FnMut(Event), mut on_raw: impl FnMut(&str)) -> Outcome {
    let failed = |t: &str| Outcome { ok: false, text: t.into(), session: session.map(String::from), reason: "failed", denied: vec![] };
    let Some(bin) = find() else { return failed("Claude Code was not found.") };
    let mut c = program(&bin);
    c.args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--restricted", "--strict-mcp-config", "--tools", TOOLS, "--permission-mode", "acceptEdits", "--permission-prompts", "none", "--plugin-dir"]).arg(resources("plugin"));
    let model = settings().model;
    if model != "default" { c.args(["--model", &model]); }
    if let Some(s) = session { c.args(["--resume", s]); }
    let mut child = match c.current_dir(cwd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() { Ok(c) => c, Err(e) => return failed(&e.to_string()) };
    let pid = child.id();
    stop.pid.store(pid, SeqCst);
    if stop.is_cancelled() { kill_tree(pid) }
    let (Some(mut to), Some(out), Some(mut err)) = (child.stdin.take(), child.stdout.take(), child.stderr.take()) else { return failed("Claude Code did not start.") };
    let words = prompt.to_string();
    std::thread::spawn(move || { let _ = to.write_all(words.as_bytes()); });
    let (tx, rx) = mpsc::channel::<String>();
    std::thread::spawn(move || for l in BufReader::new(out).split(b'\n').map_while(Result::ok) { if tx.send(String::from_utf8_lossy(&l).into_owned()).is_err() { break } });
    let grumble = std::thread::spawn(move || { let mut b = vec![]; let _ = err.read_to_end(&mut b); String::from_utf8_lossy(&b).into_owned() });
    let mut reader = Reader::default();
    let (mut now_in, mut limited, mut silent) = (session.map(String::from), false, false);
    let mut result: Option<(bool, String, Vec<String>)> = None;
    loop {
        match rx.recv_timeout(SILENCE) {
            Err(mpsc::RecvTimeoutError::Timeout) => { silent = true; kill_tree(pid); break }
            Err(_) => break,
            Ok(line) => {
                if !line.contains("\"stream_event\"") { on_raw(&line) }
                for e in reader.line(&line) {
                    match &e { Event::Session { id } => now_in = Some(id.clone()), Event::Limit { .. } => limited = true, Event::Result { ok, text, denied, .. } => result = Some((*ok, text.clone(), denied.clone())), _ => {} }
                    if !stop.is_cancelled() { on_event(e) }
                }
            }
        }
    }
    let code = child.wait().ok().and_then(|s| s.code());
    stop.pid.store(0, SeqCst);
    let err = tail(&grumble.join().unwrap_or_default(), 4000);
    let (good, said, denied) = result.unwrap_or((false, String::new(), vec![]));
    let said = if silent { "It went silent for five minutes. Continue to pick up where it left off.".into() } else if said.is_empty() { err.trim().to_string() } else { said };
    let is = |re: &str, t: &str| Regex::new(re).is_ok_and(|r| r.is_match(t));
    let reason = if stop.is_cancelled() { "cancelled" } else if good { "done" } else if is("(?i)no conversation found", &format!("{said}{err}")) { "lost-session" } else if limited || is("(?i)usage limit|limit reached|rate limit", &said) { "limit" } else if is(r"(?i)not logged in|please run /login|authentication|invalid api key|oauth", &said) { "signed-out" } else { "failed" };
    log(format!("Claude ended: {reason} (exit {}){}", code.map_or("none".into(), |c| c.to_string()), if reason == "failed" { format!(" {}", head(&said, 300)) } else { String::new() }));
    Outcome { ok: reason == "done", text: said, session: now_in, reason, denied }
}
/// A tiny real task, to see that everything works together.
pub fn test() -> Status {
    let s = check();
    if s.state != "ready" { return s }
    let dir = std::env::temp_dir().join(format!("reel-test-{}", uid(3)));
    if let Err(e) = std::fs::create_dir_all(&dir) { return Status { state: "error", detail: e.to_string(), ..s } }
    let r = run(&dir, "Write a file named ready.txt containing the single word ready. Then stop.", None, &Handle::default(), |_| {}, |_| {});
    let ok = r.ok && dir.join("ready.txt").exists();
    remove(&dir);
    if ok { let t = now(); *TESTED.lock().unwrap_or_else(|e| e.into_inner()) = Some(t); return Status { tested: Some(t), detail: "Claude completed a small test task.".into(), ..s } }
    let why = head(&r.text, 240);
    Status { state: if r.reason == "signed-out" { "signed-out" } else { "error" }, detail: if why.is_empty() { "The test task did not finish.".into() } else { why }, ..s }
}
/// Starts Claude Code's own sign-in, and finds the address it wants to be opened.
pub fn login() -> Res<Value> {
    let Some(bin) = find() else { return Ok(json!({"started": false, "url": null, "detail": "Claude Code was not found."})) };
    let mut c = program(&bin).args(["auth", "login"]).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn()?;
    let said = Arc::new(Mutex::new(String::new()));
    let pipes: [Option<Box<dyn Read + Send>>; 2] = [c.stdout.take().map(|p| Box::new(p) as _), c.stderr.take().map(|p| Box::new(p) as _)];
    for mut p in pipes.into_iter().flatten() {
        let s = said.clone();
        std::thread::spawn(move || { let mut b = [0u8; 4096]; while let Ok(n) = p.read(&mut b) { if n == 0 { break } if let Ok(mut s) = s.lock() { s.push_str(&String::from_utf8_lossy(&b[..n])) } } });
    }
    std::thread::sleep(Duration::from_millis(2500));
    let over = c.try_wait().ok().flatten();
    if over.is_none() { let pid = c.id(); std::thread::spawn(move || { if crate::run::wait(&mut c, Duration::from_secs(600)).is_none() { kill_tree(pid); let _ = c.wait(); } }); }
    let url = said.lock().ok().and_then(|s| Regex::new(r"https://\S+").ok()?.find(&s).map(|m| m.as_str().to_string()));
    let detail = if url.is_some() { "Finish signing in in your browser, then check again." } else { "Claude Code opened its sign-in page. Finish there, then check again." };
    Ok(json!({"started": over.is_none_or(|s| s.success()), "url": url, "detail": detail}))
}
/// Only Claude's own pages may be opened for signing in.
pub fn is_sign_in(url: &str) -> bool { Regex::new(r"^https://([a-z0-9-]+\.)*(claude\.ai|claude\.com|anthropic\.com)/").is_ok_and(|r| r.is_match(url)) }
#[cfg(test)]
mod tests {
    #[test]
    fn opens_only_claude_pages() {
        assert!(super::is_sign_in("https://claude.ai/oauth/authorize?x=1"));
        for bad in ["http://claude.ai/", "https://claude.ai.evil.com/", "https://evilclaude.ai/", "javascript:alert(1)"] { assert!(!super::is_sign_in(bad), "{bad}") }
    }
}
