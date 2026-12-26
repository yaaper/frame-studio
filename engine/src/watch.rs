//! Watches a scene the way a viewer would: does anything happen, are faces and words where the phone lets them be seen, does
//! one line of text lie on another. It looks twice a second, and only speaks up when something is wrong for a while.
use crate::canvas::Page;
use crate::fail::Res;
use crate::js::{fixed, json as js_json, round};
use crate::picture::difference;
use serde_json::Value;

/// Nothing new for longer than this, and people scroll on.
const DEAD: f64 = 2.5;
/// Less change than this between two looks is breathing and blinking.
const STILL: f32 = 0.35;
/// How much of the smaller text may be covered by another.
const COVERED: f64 = 0.32;
/// A fault has to last this many looks. Passing by is fine.
const LASTS: usize = 2;
const STEP: f64 = 0.5;

#[derive(Clone, Debug, PartialEq)]
pub struct Thing { pub id: String, pub face: bool, pub text: String, pub x: f64, pub y: f64, pub w: f64, pub h: f64 }
fn things(v: &Value) -> Vec<Thing> {
    let n = |e: &Value, k: &str| e[k].as_f64().unwrap_or(0.0);
    v.as_array().into_iter().flatten().map(|e| Thing { id: e["id"].as_str().unwrap_or("").into(), face: e["face"] == true, text: e["text"].as_str().unwrap_or("").into(), x: n(e, "x"), y: n(e, "y"), w: n(e, "w"), h: n(e, "h") }).collect()
}
/// The stretches in which nothing happens, from how much each look differs from the one before.
pub fn stretches(change: &[f32], step: f64) -> Vec<(f64, f64)> {
    let mut out = vec![];
    let mut from = None;
    for (i, c) in change.iter().chain([&f32::MAX]).enumerate() {
        let t = i as f64 * step;
        if *c < STILL { from.get_or_insert(t); } else if let Some(f) = from.take() { if t - f > DEAD - 1e-6 { out.push((f, t)) } }
    }
    out
}
/// What is wrong with one look, in words that name the thing.
pub fn misplaced(l: &[Thing], (w, h): (f64, f64), band: Option<f64>) -> Vec<String> {
    let mut out = vec![];
    let tall = h > w * 1.6;
    for t in l {
        let (cx, cy) = ((t.x + t.w / 2.0) / w, (t.y + t.h / 2.0) / h);
        let what = if t.face { format!("The face of “{}”", t.id) } else { format!("The text “{}”", t.id) };
        // Where phones lay their own buttons and words over an upright film.
        if tall && !(0.0..=1.0).contains(&cx) { continue }
        if tall && (0.0..0.06).contains(&cy) { out.push(format!("{what} is at the very top, under the bar of the app")) }
        else if tall && (0.74..=1.0).contains(&cy) { out.push(format!("{what} is in the lowest quarter, under the words of the app")) }
        else if tall && cx > 0.87 && cy > 0.42 && cy <= 1.0 { out.push(format!("{what} is at the right edge, under the buttons of the app")) }
        if let Some(y) = band { let (a, b) = ((y - 0.05) * h, (y + 0.05) * h); let over = (t.y + t.h).min(b) - t.y.max(a); if over > t.h.min(b - a) * 0.4 { out.push(format!("{what} lies in the band of the captions")) } }
    }
    let texts: Vec<&Thing> = l.iter().filter(|t| !t.face && t.w > 1.0 && t.h > 1.0).collect();
    for (i, a) in texts.iter().enumerate() {
        for b in &texts[i + 1..] {
            let (ow, oh) = ((a.x + a.w).min(b.x + b.w) - a.x.max(b.x), (a.y + a.h).min(b.y + b.h) - a.y.max(b.y));
            if ow > 0.0 && oh > 0.0 && ow * oh / (a.w * a.h).min(b.w * b.h) > COVERED { out.push(format!("The texts “{}” and “{}” lie on each other", a.id, b.id)) }
        }
    }
    out
}
pub fn faults(page: &mut Page, scene: &str, size: (f64, f64), duration: f64, fps: f64, band: Option<f64>) -> Res<Vec<String>> {
    let looks = (duration / STEP).floor() as usize;
    let (mut change, mut last): (Vec<f32>, Option<Vec<f32>>) = (vec![], None);
    let mut seen: Vec<(String, Vec<f64>)> = vec![];
    for i in 0..=looks {
        let t = (i as f64 * STEP).min(duration - 1.5 / fps).max(0.0);
        let grey = page.grab(round(t * fps) as u32)?.cut(size.1 as usize).grey();
        if let Some(l) = &last { change.push(difference(&grey, l)) }
        last = Some(grey);
        let now = things(&page.ask(&format!("return JSON.stringify(RM.seen({}))", js_json(scene)))?);
        for f in misplaced(&now, size, band) { match seen.iter_mut().find(|(k, _)| *k == f) { Some(x) => x.1.push(t), None => seen.push((f, vec![t])) } }
    }
    if std::env::var_os("REEL_WATCH").is_some() { eprintln!("{scene} change {change:.2?}") }
    let s = |v: f64| fixed(v, 1);
    let mut out: Vec<String> = stretches(&change, STEP).into_iter().map(|(a, b)| format!("Nothing happens from {} to {} s", s(a), s(b.min(duration)))).collect();
    out.extend(seen.into_iter().filter(|(_, at)| at.len() > LASTS).map(|(f, at)| format!("{f}, from {} to {} s", s(at[0]), s(at[at.len() - 1]))));
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_scene_may_hold_its_breath_but_not_for_long() {
        assert_eq!(stretches(&[3.0, 0.1, 0.1, 0.1, 2.0], 0.5), vec![]);
        assert_eq!(stretches(&[3.0, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1], 0.5), vec![(0.5, 3.5)]);
        assert_eq!(stretches(&[], 0.5), vec![]);
    }
    #[test]
    fn faces_and_words_stay_where_they_can_be_seen() {
        let t = |id: &str, face: bool, x: f64, y: f64, w: f64, h: f64| Thing { id: id.into(), face, text: "x".into(), x, y, w, h };
        let tall = (1080.0, 1920.0);
        assert_eq!(misplaced(&[t("ada", true, 400.0, 600.0, 200.0, 200.0)], tall, Some(0.72)), Vec::<String>::new());
        assert!(misplaced(&[t("ada", true, 950.0, 1100.0, 120.0, 120.0)], tall, None)[0].contains("buttons"));
        assert!(misplaced(&[t("ada", true, 400.0, 1600.0, 120.0, 120.0)], tall, None)[0].contains("lowest quarter"));
        assert_eq!(misplaced(&[t("ada", true, 1700.0, 900.0, 120.0, 120.0)], (1920.0, 1080.0), None), Vec::<String>::new());
        assert!(misplaced(&[t("sign", false, 100.0, 1340.0, 500.0, 90.0)], tall, Some(0.72))[0].contains("captions"));
        let two = [t("a", false, 100.0, 500.0, 400.0, 100.0), t("b", false, 150.0, 540.0, 200.0, 80.0)];
        assert_eq!(misplaced(&two, tall, None), ["The texts “a” and “b” lie on each other"]);
    }
}
