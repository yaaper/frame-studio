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
use std::ffi::OsString;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::{Arc, Mutex, MutexGuard, mpsc};
use std::time::Duration;

/// File tools only, confined to the folder of the film. No shell, no web. Only the check of a script may search the web, in an
/// empty folder of its own, and even there no page is opened.
const TOOLS: &str = "Read,Write,Edit,Glob,Grep,Skill";
const WITH_WEB: &str = "Read,Write,Edit,Glob,Grep,Skill,WebSearch";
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
    // What Claude Code needs itself, such as Node, usually lies next to it.
    if let Some(d) = bin.parent().filter(|d| d.is_absolute()) {
        let rest = std::env::var_os("PATH").unwrap_or_default();
        if let Ok(p) = std::env::join_paths(std::env::split_paths(&rest).chain([d.to_path_buf()])) { c.env("PATH", p); }
    }
    c
}
#[cfg(unix)]
fn can_run(f: &Path) -> bool { use std::os::unix::fs::PermissionsExt; std::fs::metadata(f).is_ok_and(|m| m.is_file() && m.permissions().mode() & 0o111 != 0) }
#[cfg(windows)]
fn can_run(f: &Path) -> bool { f.is_file() }
const NAMES: &[&str] = if cfg!(windows) { &["claude.exe", "claude.cmd"] } else { &["claude"] };
/// Where installers put programs. An app opened from the menu does not get the folders a terminal adds, so they are listed here.
fn places(path: Option<OsString>, home: &Path) -> Vec<PathBuf> {
    let mut all: Vec<PathBuf> = path.map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    for d in [".local/bin", ".claude/local", ".npm-global/bin", ".npm-packages/bin", ".volta/bin", ".bun/bin", ".local/share/pnpm", "Library/pnpm", ".yarn/bin", ".asdf/shims", ".local/share/mise/shims", "bin"] { all.push(home.join(d)) }
    if cfg!(windows) { all.push(home.join("AppData/Roaming/npm")) }
    all.extend(["/usr/local/bin", "/opt/homebrew/bin", "/home/linuxbrew/.linuxbrew/bin", "/snap/bin"].map(PathBuf::from));
    // Node version managers keep one folder for every version. The newest comes first.
    for (d, end) in [(".nvm/versions/node", "bin"), (".local/share/fnm/node-versions", "installation/bin")] {
        let number = |p: &PathBuf| p.file_name().map(|n| n.to_string_lossy().split(|c: char| !c.is_ascii_digit()).filter_map(|x| x.parse::<u32>().ok()).collect::<Vec<_>>()).unwrap_or_default();
        let mut found: Vec<PathBuf> = std::fs::read_dir(home.join(d)).map(|r| r.flatten().map(|e| e.path()).collect()).unwrap_or_default();
        found.sort_by_key(|p| std::cmp::Reverse(number(p)));
        all.extend(found.into_iter().map(|p| p.join(end)));
    }
    all.retain(|d| d.is_absolute());
    all
}
fn look_in(dirs: &[PathBuf]) -> Option<PathBuf> { dirs.iter().flat_map(|d| NAMES.iter().map(move |n| d.join(n))).find(|f| can_run(f)) }
/// The person's own terminal knows every other place. It is asked last, because that can take a moment.
#[cfg(unix)]
fn ask_shell(shell: &Path) -> Option<PathBuf> {
    if !can_run(shell) { return None }
    let mut c = command(shell);
    c.args(["-ilc", "command -v claude"]);
    // Whatever the start-up files print comes before the answer.
    finish(c, "", 5).text().lines().rev().map(|l| PathBuf::from(l.trim())).find(|f| f.is_absolute() && can_run(f))
}
#[cfg(windows)]
fn ask_shell(_: &Path) -> Option<PathBuf> { None }
pub fn find() -> Option<PathBuf> {
    static TOLD: Mutex<Option<PathBuf>> = Mutex::new(None);
    let own = settings().claude_path;
    if !own.is_empty() { return Some(PathBuf::from(own)).filter(|f| can_run(f)) }
    if let Some(f) = look_in(&places(std::env::var_os("PATH"), &dirs::home_dir().unwrap_or_default())) { return Some(f) }
    let mut told = TOLD.lock().unwrap_or_else(|e| e.into_inner());
    if !told.as_ref().is_some_and(|f| can_run(f)) { *told = ask_shell(&PathBuf::from(std::env::var_os("SHELL").unwrap_or("/bin/sh".into()))) }
    told.clone()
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
pub struct Handle { pids: Arc<Mutex<Vec<u32>>>, cancelled: Arc<AtomicBool> }
impl Handle {
    fn all(&self) -> MutexGuard<'_, Vec<u32>> { self.pids.lock().unwrap_or_else(|e| e.into_inner()) }
    fn add(&self, pid: u32) { self.all().push(pid) }
    fn drop(&self, pid: u32) { self.all().retain(|p| *p != pid) }
    pub fn cancel(&self) { self.cancelled.store(true, SeqCst); for p in self.all().iter() { kill_tree(*p) } }
    pub fn is_cancelled(&self) -> bool { self.cancelled.load(SeqCst) }
}
pub struct Outcome { pub ok: bool, pub text: String, pub session: Option<String>, pub reason: &'static str, pub denied: Vec<String> }
/// `branch` goes on from a conversation without adding to it, so that several can go on from the same point at once.
pub fn run(cwd: &Path, prompt: &str, session: Option<&str>, branch: bool, stop: &Handle, on_event: impl FnMut(Event), on_raw: impl FnMut(&str)) -> Outcome { run_with(false, cwd, prompt, session, branch, stop, on_event, on_raw) }
/// The same, with the choice to let Claude search the web.
#[allow(clippy::too_many_arguments)]
pub fn run_with(web: bool, cwd: &Path, prompt: &str, session: Option<&str>, branch: bool, stop: &Handle, mut on_event: impl FnMut(Event), mut on_raw: impl FnMut(&str)) -> Outcome {
    let failed = |t: &str| Outcome { ok: false, text: t.into(), session: session.map(String::from), reason: "failed", denied: vec![] };
    let Some(bin) = find() else { return failed("Claude Code was not found.") };
    let mut c = program(&bin);
    c.args(["-p", "--output-format", "stream-json", "--verbose", "--include-partial-messages", "--restricted", "--strict-mcp-config", "--tools", if web { WITH_WEB } else { TOOLS }, "--permission-mode", "acceptEdits", "--permission-prompts", "none", "--plugin-dir"]).arg(resources("plugin"));
    // Named twice: once to have it at all, and once so that nobody has to be asked for it.
    if web { c.args(["--allowedTools", "WebSearch"]); }
    let model = settings().model;
    if model != "default" { c.args(["--model", &model]); }
    if let Some(s) = session { c.args(["--resume", s]); if branch { c.arg("--fork-session"); } }
    let mut child = match c.current_dir(cwd).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn() { Ok(c) => c, Err(e) => return failed(&e.to_string()) };
    let pid = child.id();
    stop.add(pid);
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
    stop.drop(pid);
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
    let r = run(&dir, "Write a file named ready.txt containing the single word ready. Then stop.", None, false, &Handle::default(), |_| {}, |_| {});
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
    #[cfg(unix)]
    #[test]
    fn finds_claude_where_only_a_terminal_would_look() {
        use super::*;
        use std::os::unix::fs::PermissionsExt;
        let home = std::env::temp_dir().join(format!("reel-find-{}", uid(4)));
        let put = |rel: &str, words: &str| { let f = home.join(rel); std::fs::create_dir_all(f.parent().unwrap()).unwrap(); std::fs::write(&f, words).unwrap(); std::fs::set_permissions(&f, std::fs::Permissions::from_mode(0o755)).unwrap(); f };
        // Only this home counts here, not what the computer running the test has installed.
        let seek = |path: &str| look_in(&places(Some(path.into()), &home).into_iter().filter(|d| d.starts_with(&home)).collect::<Vec<_>>());
        assert_eq!(seek("/usr/bin"), None);
        let odd = put("somewhere/odd/claude", "");
        let shell = put("shell", &format!("#!/bin/sh\necho Welcome back\necho {}\n", odd.display()));
        assert_eq!(ask_shell(&shell), Some(odd));
        assert_eq!(ask_shell(&put("quiet", "#!/bin/sh\nexit 1\n")), None);
        put(".nvm/versions/node/v9.11.2/bin/claude", "");
        let newest = put(".nvm/versions/node/v24.1.0/bin/claude", "");
        assert_eq!(seek("/usr/bin"), Some(newest));
        let npm = put(".npm-global/bin/claude", "");
        assert_eq!(seek("/usr/bin:/bin"), Some(npm));
        let first = put("mine/claude", "");
        assert_eq!(seek(&format!("/usr/bin:{}", home.join("mine").display())), Some(first), "what PATH says comes first");
        remove(&home);
    }
    #[test]
    fn opens_only_claude_pages() {
        assert!(super::is_sign_in("https://claude.ai/oauth/authorize?x=1"));
        for bad in ["http://claude.ai/", "https://claude.ai.evil.com/", "https://evilclaude.ai/", "javascript:alert(1)"] { assert!(!super::is_sign_in(bad), "{bad}") }
    }
}
