//! Small, careful things with files, and the log.
use crate::fail::{Res, no};
use crate::js;
use serde::Serialize;
use sha1::{Digest, Sha1};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::Mutex;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

pub fn now() -> f64 { SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |d| d.as_millis() as f64) }
/// Writes next to the file, then renames, so a crash never leaves half a project behind.
pub fn write(file: &Path, data: impl AsRef<[u8]>) -> Res {
    static N: AtomicU64 = AtomicU64::new(0);
    if let Some(d) = file.parent() { fs::create_dir_all(d)? }
    let tmp = PathBuf::from(format!("{}.{}-{}.tmp", file.display(), std::process::id(), N.fetch_add(1, Ordering::Relaxed)));
    fs::write(&tmp, data)?;
    if let Err(e) = fs::rename(&tmp, file) { let _ = fs::remove_file(&tmp); return Err(e.into()) }
    Ok(())
}
pub fn write_json<T: Serialize>(file: &Path, v: &T) -> Res { write(file, js::pretty(v)) }
pub fn read_json(file: &Path) -> Res<serde_json::Value> { Ok(serde_json::from_str(&fs::read_to_string(file)?)?) }

/// A path without `.` and `..`, whether or not it exists.
pub fn tidy(p: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in p.components() { match c { Component::CurDir => {} Component::ParentDir => { out.pop(); } c => out.push(c) } }
    out
}
/// Finds a project-relative path and refuses anything that lands outside, links included.
pub fn inside(root: &Path, rel: &str) -> Option<PathBuf> {
    let base = tidy(root);
    let full = tidy(&base.join(rel));
    if !full.starts_with(&base) { return None }
    match (fs::canonicalize(&full), fs::canonicalize(&base)) {
        (Ok(real), Ok(real_base)) => real.starts_with(real_base).then_some(full),
        _ => Some(full),
    }
}
pub fn uid(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    if getrandom::fill(&mut b).is_err() { b = now().to_bits().to_le_bytes().iter().cycle().take(bytes).copied().collect() }
    b.iter().map(|x| format!("{x:02x}")).collect()
}
pub fn hash(data: impl AsRef<[u8]>) -> String { Sha1::digest(data).iter().map(|x| format!("{x:02x}")).collect() }
/// Files and folders inside a folder, sorted by name. Nothing when it is not there.
pub fn names(dir: &Path) -> Vec<String> {
    let mut l: Vec<String> = fs::read_dir(dir).map(|d| d.flatten().map(|e| e.file_name().to_string_lossy().into_owned()).collect()).unwrap_or_default();
    l.sort();
    l
}
pub fn copy_dir(from: &Path, to: &Path, take: &dyn Fn(&Path) -> bool) -> Res {
    fs::create_dir_all(to)?;
    for e in fs::read_dir(from)? {
        let e = e?;
        let (a, b) = (e.path(), to.join(e.file_name()));
        if !take(&a) { continue }
        let kind = e.file_type()?;
        if kind.is_dir() { copy_dir(&a, &b, take)? } else if kind.is_file() { fs::copy(&a, &b)?; }
    }
    Ok(())
}
pub fn remove(p: &Path) {
    let _ = if fs::symlink_metadata(p).is_ok_and(|m| m.is_dir()) { fs::remove_dir_all(p) } else { fs::remove_file(p) };
}
pub fn size_of(dir: &Path, count: &dyn Fn(&Path) -> bool) -> f64 {
    let mut n = 0.0;
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let (p, Ok(kind)) = (e.path(), e.file_type()) else { continue };
        if kind.is_dir() { n += size_of(&p, count) } else if kind.is_file() && count(&p) { n += e.metadata().map_or(0.0, |m| m.len() as f64) }
    }
    n
}
pub fn text(p: &Path) -> String { p.to_string_lossy().into_owned() }
pub fn base_name(p: &str) -> String { Path::new(p).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default() }
pub fn ext(p: &str) -> String { Path::new(p).extension().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default() }
/// Tells whether the studio may write somewhere by trying, because asking is not enough on every kind of drive.
pub fn can_write(dir: &Path) -> Res {
    let probe = dir.join(format!(".write-test-{}", std::process::id()));
    if fs::write(&probe, "").is_err() { return no("The studio is not allowed to write in that folder. Choose another one.") }
    let _ = fs::remove_file(probe);
    Ok(())
}
/// Free room on the disk a folder is on. Tests can pretend that a disk is full.
pub fn free_at(dir: &Path) -> Option<f64> {
    #[cfg(debug_assertions)]
    if let Some(n) = fs::read_to_string(crate::settings::user_dir("room.txt")).ok().and_then(|t| t.trim().parse().ok()) { return Some(n) }
    room(dir)
}
#[cfg(unix)]
fn room(dir: &Path) -> Option<f64> {
    use std::os::unix::ffi::OsStrExt;
    let c = std::ffi::CString::new(standing(dir).as_os_str().as_bytes()).ok()?;
    let mut s: libc::statvfs = unsafe { std::mem::zeroed() };
    // SAFETY: the path is a valid C string and `s` is large enough for the answer.
    (unsafe { libc::statvfs(c.as_ptr(), &mut s) } == 0).then(|| s.f_bavail as f64 * s.f_frsize as f64)
}
#[cfg(windows)]
fn room(dir: &Path) -> Option<f64> {
    use std::os::windows::ffi::OsStrExt;
    #[link(name = "kernel32")]
    unsafe extern "system" { fn GetDiskFreeSpaceExW(dir: *const u16, mine: *mut u64, total: *mut u64, free: *mut u64) -> i32; }
    let w: Vec<u16> = standing(dir).as_os_str().encode_wide().chain([0]).collect();
    let mut mine = 0u64;
    // SAFETY: the path ends in a zero and `mine` outlives the call.
    (unsafe { GetDiskFreeSpaceExW(w.as_ptr(), &mut mine, std::ptr::null_mut(), std::ptr::null_mut()) } != 0).then_some(mine as f64)
}
/// The nearest folder that exists, so free space is known before a new folder is made.
pub fn standing(dir: &Path) -> PathBuf {
    let mut d = dir;
    while !d.exists() { match d.parent() { Some(p) if !p.as_os_str().is_empty() => d = p, _ => break } }
    d.to_path_buf()
}
/// Which disk a folder is on.
#[cfg(unix)]
pub fn disk_of(dir: &Path) -> String { use std::os::unix::fs::MetadataExt; fs::metadata(standing(dir)).map_or(String::new(), |m| m.dev().to_string()) }
#[cfg(windows)]
pub fn disk_of(dir: &Path) -> String { standing(dir).components().next().map(|c| c.as_os_str().to_string_lossy().to_lowercase()).unwrap_or_default() }

static LOG: Mutex<Vec<String>> = Mutex::new(Vec::new());
pub fn log(line: impl AsRef<str>) {
    let t = (now() / 1000.0) as u64 % 86400;
    let mut l = LOG.lock().unwrap_or_else(|e| e.into_inner());
    l.push(format!("{:02}:{:02}:{:02}  {}", t / 3600, t / 60 % 60, t % 60, js::head(line.as_ref(), 1200)));
    if l.len() > 800 { l.drain(..200); }
}
pub fn log_lines(last: usize) -> Vec<String> { let l = LOG.lock().unwrap_or_else(|e| e.into_inner()); l[l.len().saturating_sub(last)..].to_vec() }
/// Today as 2026-12-23.
pub fn today() -> String {
    // Days since 1970 to a date, by the usual civil calendar steps.
    let z = (now() / 86_400_000.0) as i64 + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let (d, m) = (doy - (153 * mp + 2) / 5 + 1, if mp < 10 { mp + 3 } else { mp - 9 });
    format!("{:04}-{m:02}-{d:02}", yoe + era * 400 + i64::from(m <= 2))
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn stays_inside_even_through_links() {
        let d = std::env::temp_dir().join(format!("reel-unit-{}", uid(4)));
        fs::create_dir_all(d.join("in")).unwrap();
        fs::write(d.join("secret"), "x").unwrap();
        fs::write(d.join("in/a"), "x").unwrap();
        #[cfg(unix)]
        std::os::unix::fs::symlink(d.join("secret"), d.join("in/link")).unwrap();
        assert_eq!(inside(&d.join("in"), "a"), Some(d.join("in/a")));
        for bad in ["../secret", "/etc/passwd", "x/../../secret"] { assert_eq!(inside(&d.join("in"), bad), None, "{bad}") }
        #[cfg(unix)]
        assert_eq!(inside(&d.join("in"), "link"), None);
        remove(&d);
    }
    #[test]
    fn knows_the_date() { assert_eq!(today().len(), 10); assert!(today().as_str() > "2026-01-01") }
}
