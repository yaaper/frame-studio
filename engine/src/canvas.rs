//! A page that is never shown. It draws the exact frame it is asked for and hands over the pixels.
//! Each system brings its own browser engine, so each has its own version of this file's one type.
use crate::fail::Res;
use crate::picture::Picture;
use serde_json::Value;

#[cfg(target_os = "linux")]
#[path = "canvas_linux.rs"]
mod system;
#[cfg(not(target_os = "linux"))]
compile_error!("Only Linux has a drawing page so far. canvas_linux.rs shows what another system has to provide.");
pub use system::{Page, begin, silence};

/// What a page says about itself once it is ready.
pub struct Opened { pub errors: Vec<String>, pub built: Value }
/// How many frames of an export are on their way at once.
const AHEAD: usize = 3;
/// Room under the picture for the frame number.
pub const STRIP: usize = 16;
/// Errors that a page reports while it runs, kept where the studio can read them.
pub const LISTEN: &str = "window.__said=[];addEventListener('error',e=>__said.push(String(e.message)));{const old=console.error;console.error=(...a)=>{__said.push(a.map(String).join(' '));old(...a)}}";

impl Page {
    pub fn open(&mut self, url: &str) -> Res<Opened> {
        self.load(url)?;
        let v = self.ask("await RM.film.ready; return JSON.stringify({ errors: RM.errors, built: RM.built })")?;
        Ok(Opened { errors: v["errors"].as_array().map(|a| a.iter().map(|e| e["message"].as_str().unwrap_or("").to_string()).collect()).unwrap_or_default(), built: v["built"].clone() })
    }
    pub fn said(&mut self) -> Vec<String> {
        self.ask("return JSON.stringify(window.__said)").ok().and_then(|v| v.as_array().map(|a| a.iter().filter_map(Value::as_str).map(|s| crate::js::head(s, 300)).collect())).unwrap_or_default()
    }
    /// Asks for one frame. It is only handed over once the number drawn under it is the right one.
    pub fn grab(&mut self, n: u32) -> Res<Picture> {
        for _ in 0..40 {
            let asked = self.request(n);
            let p = self.wait(&asked)?;
            if number(&p) == Some(n) { return Ok(p) }
        }
        crate::fail::no(format!("Frame {n} was not drawn in time"))
    }
    /// Hands over a run of frames, one by one. The page is always asked a little ahead, so it draws while the last picture is copied.
    pub fn run(&mut self, first: u32, count: u32, mut each: impl FnMut(Picture) -> bool) -> Res {
        let mut asked = std::collections::VecDeque::with_capacity(AHEAD);
        let mut next = first;
        for n in first..first + count {
            while next < first + count && asked.len() < AHEAD { asked.push_back(self.request(next)); next += 1 }
            let Some(one) = asked.pop_front() else { break };
            let p = self.wait(&one)?;
            // A wrong number means the page was late. That frame is asked for again, on its own.
            if !each(if number(&p) == Some(n) { p } else { self.grab(n)? }) { break }
        }
        Ok(())
    }
}
/// The strip spells the frame number in sixteen black and white cells.
fn number(p: &Picture) -> Option<u32> {
    if p.w < 256 || p.h < STRIP { return None }
    let y = p.h - STRIP / 2;
    let mut n = 0u32;
    for i in 0..16 { if p.px[(y * p.w + i * 16 + 8) * 4 + 1] > 127 { n |= 1 << i } }
    n.checked_sub(1)
}
