//! Reference pictures. A program of the person's choice draws them before the scenes, and Claude looks at them while it draws.
//! They never become part of the film: every scene is still code. Some programs can also redraw a picture as shapes, and
//! those shapes may be used in a scene, because shapes are code too.
use crate::claude::Handle;
use crate::fail::{Res, no};
use crate::files::{log, now, read_json, remove, text, write};
use crate::js::{head, num};
use crate::media::{opens, split_command};
use crate::model::{Project, REFERENCES, Reference, References, shaped};
use crate::run::{command, finish_unless};
use crate::settings::settings;
use crate::stage;
use crate::store::at;
use regex::Regex;
use std::fs;
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::{LazyLock, Mutex};

/// Pictures that are made at the same time.
const TOGETHER: usize = 3;
/// A drawing larger than this is a tracing, and nobody can edit that.
const MAX_DRAWING: usize = 120_000;

pub fn ready() -> bool { !settings().picture_command.trim().is_empty() }
/// The pictures Claude asked for, or what is wrong with the list in words Claude can act on.
pub fn wanted(id: &str) -> Result<Vec<Reference>, String> {
    let v = read_json(&stage::path(id, "pictures.json")).map_err(|_| "pictures.json is missing. Load reel:reference-pictures and write it".to_string())?;
    let l = shaped::<References>(&REFERENCES, &v).map_err(|e| format!("pictures.json: {e}"))?.pictures;
    match l.iter().enumerate().find(|(i, r)| l[..*i].iter().any(|x| x.id == r.id)) { Some((_, r)) => Err(format!("pictures.json: the id {} is used twice", r.id)), None => Ok(l) }
}
/// What every picture of one kind needs, so that it can be drawn from.
fn framed(r: &Reference, p: &Project) -> String {
    let film = format!("Canvas: the shape of the film, {} wide to {} high.", num(p.width), num(p.height));
    let rest = match r.kind.as_str() {
        "person" => "One figure alone, whole from head to feet, three-quarter front view, standing at ease with the arms a little away from the body. Plain light background. Canvas: upright, 2 wide to 3 high.".into(),
        "thing" => "This one object alone and whole, large, from the side that shows best what it is. Plain light background. Canvas: square.".into(),
        "place" => format!("The empty place, with nobody in it. Clear foreground, middle and background. {film}"),
        _ => format!("One finished frame of a film: one clear subject, large, with quiet space around it. {film}"),
    };
    format!("{}\n\n{rest}\nClear, simple shapes with clean edges, so that an artist can redraw it as vector shapes. No lettering, no logo, no signature, no border.\n", r.prompt.trim())
}
const REDRAW: &str = "Redraw the attached picture by hand as one clean drawing in the SVG format that a person can edit.

- One <svg> with a viewBox that fits the subject. No background. No <image>, <script>, <style>, <foreignObject>, <text>, filters or outside links.
- One <g id=\"…\"> for each part that someone would want to move or recolour. For a person: head, and in it hair, face, eyes, eyebrow-left, eyebrow-right, nose and mouth; body; arm-left, arm-right, leg-left, leg-right, shoe-left, shoe-right; and held-… for whatever is in a hand. For a thing: its moving parts. Draw each limb as one whole shape from a round end at the shoulder or hip to the hand or ankle. The round end lies under the clothes of the body, so that the limb can turn. Left and right are as seen in the picture.
- For a person also one <g id=\"joints\" display=\"none\"> with a <circle r=\"4\"> at the middle of each joint: neck, shoulder-left, elbow-left, wrist-left, hip-left, knee-left, ankle-left, and the same with -right. The id of each circle is joint-neck, joint-shoulder-left and so on.
- Smooth paths with few points, flat fills, one shadow shape for each part. At most 25 KB.
- Keep the silhouette, the proportions, the colours and the expression of the picture.
";
/// Shapes only. Whatever could run, load or leak out of a drawing is refused.
pub fn safe_drawing(svg: &str) -> Result<String, &'static str> {
    static BAD: LazyLock<Vec<(Regex, &str)>> = LazyLock::new(|| [
        (r"(?i)<\s*(script|foreignObject|image|iframe|style|use[^>]+href\s*=\s*.[^#])", "it holds more than shapes"), (r"(?i)\son\w+\s*=", "it holds code"), (r"(?i)<!(ENTITY|DOCTYPE)", "it is not a plain drawing"),
        (r#"(?i)(href\s*=\s*["']\s*[^#"'\s])|url\(\s*["']?\s*[^#"'\s)]"#, "it links to something outside"),
    ].into_iter().map(|(r, w)| (Regex::new(r).unwrap(), w)).collect());
    let Some(from) = svg.find("<svg") else { return Err("there is no drawing in it") };
    let Some(to) = svg.rfind("</svg>").filter(|t| *t > from) else { return Err("it is not finished") };
    if let Some((_, why)) = BAD.iter().find(|(r, _)| r.is_match(svg)) { return Err(why) }
    let svg = &svg[from..to + 6];
    if svg.len() > MAX_DRAWING { return Err("it is too large to edit") }
    if !svg.contains("viewBox") { return Err("it has no viewBox") }
    Ok(svg.into())
}
/// Runs the person's command. `from` is a picture to redraw, for programs that can do that.
fn run(words: &str, out: &str, from: &str, seconds: u64, stop: &Handle) -> Res {
    let parts = split_command(&settings().picture_command);
    if !parts.iter().any(|x| x.contains("{out}")) { return no("The picture command needs {out} where the picture goes") }
    let all: Vec<String> = parts.iter().map(|x| x.replace("{out}", out).replace("{from}", from)).filter(|x| !x.is_empty()).collect();
    let mut c = command(&all[0]);
    c.args(&all[1..]);
    let r = finish_unless(c, words, seconds, || stop.is_cancelled());
    if fs::metadata(out).is_ok_and(|m| m.len() > 0) { return Ok(()) }
    no(format!("The picture program made nothing. {}", head(r.err.trim(), 200)))
}
fn make(p: &Project, r: &Reference, stop: &Handle) -> Res<Reference> {
    let file = format!("raw/pictures/{}.png", r.id);
    let to = at(&p.id, &file);
    if let Some(d) = to.parent() { fs::create_dir_all(d)? }
    remove(&to);
    run(&framed(r, p), &text(&to), "", 420, stop)?;
    if let Err(e) = opens(&to) { remove(&to); return Err(e) }
    let mut made = Reference { file: file.clone(), drawing: None, ..r.clone() };
    // Shapes help most for what has to move. A place or a moment is only looked at.
    if settings().picture_command.contains("{from}") && matches!(r.kind.as_str(), "person" | "thing") && !stop.is_cancelled() {
        let rel = format!("raw/pictures/{}.svg", r.id);
        let svg = at(&p.id, &rel);
        remove(&svg);
        let done = run(REDRAW, &text(&svg), &text(&to), 420, stop).map_err(|e| e.to_string()).and_then(|_| fs::read_to_string(&svg).map_err(|e| e.to_string())).and_then(|t| safe_drawing(&t).map_err(String::from));
        match done { Ok(t) => { write(&svg, t)?; made.drawing = Some(rel) } Err(e) => { remove(&svg); log(format!("The drawing of {} was not used: {e}", r.id)) } }
    }
    Ok(made)
}
/// Makes all of them, a few at a time. One that fails does not hold up the film. `told` hears how many are finished.
pub fn draw(p: &Project, todo: &[Reference], stop: &Handle, told: impl Fn(usize) + Sync) -> (Vec<Reference>, usize) {
    let (next, ready) = (AtomicUsize::new(0), AtomicUsize::new(0));
    let made: Mutex<Vec<(usize, Reference)>> = Mutex::default();
    let began = now();
    std::thread::scope(|t| for _ in 0..TOGETHER.min(todo.len()) { t.spawn(|| loop {
        let i = next.fetch_add(1, SeqCst);
        let Some(r) = todo.get(i).filter(|_| !stop.is_cancelled()) else { break };
        match make(p, r, stop) { Ok(x) => made.lock().unwrap_or_else(|e| e.into_inner()).push((i, x)), Err(e) => log(format!("Reference picture {}: {e}", r.id)) }
        told(ready.fetch_add(1, SeqCst) + 1);
    }); });
    let mut l = made.into_inner().unwrap_or_else(|e| e.into_inner());
    l.sort_by_key(|(i, _)| *i);
    log(format!("{} of {} reference pictures in {} s", l.len(), todo.len(), num(((now() - began) / 1000.0).round())));
    let lost = todo.len() - l.len();
    (l.into_iter().map(|(_, r)| r).collect(), lost)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_drawing_is_only_shapes() {
        let good = r##"<?xml version="1.0"?><svg viewBox="0 0 10 10"><defs><linearGradient id="a"/></defs><g id="head" fill="url(#a)"><path d="M0 0L5 5"/></g><use href="#head"/></svg>"##;
        assert!(safe_drawing(good).unwrap().starts_with("<svg viewBox"));
        for bad in ["<svg viewBox='0 0 1 1'><script>x()</script></svg>", "<svg viewBox='0 0 1 1' onload='x()'></svg>", "<svg viewBox='0 0 1 1'><image href='a.png'/></svg>", "<svg viewBox='0 0 1 1'><a href='https://x.y'/></svg>", "<svg viewBox='0 0 1 1'><rect fill='url(https://x.y/a)'/></svg>",
            "<!DOCTYPE svg [<!ENTITY a 'b'>]><svg viewBox='0 0 1 1'></svg>", "<svg viewBox='0 0 1 1'><style>*{}</style></svg>", "<svg viewBox='0 0 1 1'>", "sorry", "<svg><g/></svg>"] { assert!(safe_drawing(bad).is_err(), "{bad}") }
        assert!(safe_drawing(&format!("<svg viewBox='0 0 1 1'><path d='{}'/></svg>", "1 ".repeat(80_000))).is_err());
    }
}
