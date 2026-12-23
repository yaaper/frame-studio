//! Where things sit in time. Scenes follow each other, and sounds and captions are placed inside a scene.
use crate::js::{round, trim};
use crate::model::{Project, Scene};

pub const THUMBS: usize = 12;
pub fn snap(t: f64, fps: f64) -> f64 { round(t * fps) / fps }
pub fn scene_start(p: &Project, id: &str) -> f64 {
    let mut t = 0.0;
    for s in &p.scenes {
        if s.id == id { return t }
        t += s.duration;
    }
    0.0
}
pub fn total(p: &Project) -> f64 { p.scenes.iter().fold(0.0, |n, s| n + s.duration) }
pub fn scene_at(p: &Project, t: f64) -> Option<&Scene> {
    let mut end = 0.0;
    for s in &p.scenes {
        end += s.duration;
        if t < end - 1e-6 { return Some(s) }
    }
    p.scenes.last()
}
pub fn abs_start(p: &Project, scene: Option<&str>, start: f64) -> f64 {
    match scene { Some(id) if p.scenes.iter().any(|s| s.id == id) => scene_start(p, id) + start, _ => start }
}
/// Ties a moment of the film to the scene underneath it, so whatever sits there follows that scene.
pub fn anchor(p: &Project, at: f64, follow: bool) -> (Option<String>, f64) {
    match if follow { scene_at(p, at) } else { None } {
        Some(s) => (Some(s.id.clone()), (at - scene_start(p, &s.id)).max(0.0)),
        None => (None, at.max(0.0)),
    }
}
/// Scales planned lengths so they add up to the requested length on exact frames.
pub fn fit_durations(lengths: &[f64], target: f64, fps: f64) -> Vec<f64> {
    let sum: f64 = lengths.iter().fold(0.0, |a, b| a + b);
    let sum = if sum == 0.0 { 1.0 } else { sum };
    let frames = round(target * fps);
    let raw: Vec<f64> = lengths.iter().map(|l| (l / sum) * frames).collect();
    let mut out: Vec<f64> = raw.iter().map(|r| round(fps / 2.0).max(r.floor())).collect();
    let mut left = frames - out.iter().fold(0.0, |a, b| a + b);
    let mut order: Vec<usize> = (0..raw.len()).collect();
    order.sort_by(|a, b| (raw[*b] - raw[*b].floor()).total_cmp(&(raw[*a] - raw[*a].floor())));
    let mut k = 0;
    while left != 0.0 && k < 10000 && !order.is_empty() {
        let i = order[k % order.len()];
        if left > 0.0 { out[i] += 1.0; left -= 1.0 } else if out[i] > fps / 2.0 { out[i] -= 1.0; left += 1.0 }
        k += 1;
    }
    out.into_iter().map(|f| f / fps).collect()
}
pub fn clock(t: f64) -> String {
    let s = t.max(0.0);
    format!("{}:{:02}", (s / 60.0).floor(), (s % 60.0).floor())
}
/// The moment inside a scene that small frame `i` is taken at, so a still and the film can show the same instant.
pub fn thumb_time(duration: f64, fps: f64, i: usize) -> f64 {
    let frames = round(duration * fps).max(1.0);
    if i == 0 { 0.0 } else { (frames - 1.0).min((((i as f64 + 0.5) / THUMBS as f64) * frames).floor()) / fps }
}
pub fn four(v: f64) -> f64 { trim(v, 4) }
