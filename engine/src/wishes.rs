//! What the person wants changed, put into words for Claude. Notes about one scene go to it together.
use crate::js::{fixed, head, num, round};
use crate::model::{Project, Scene, Wish};
use crate::prompts::labelled;
use crate::timing::drawn_at;

/// A place in the picture, the way a person would say it, and where that is exactly.
fn place(p: &Project, w: &Wish) -> Option<String> {
    let s = w.spot.as_ref()?;
    let side = |v: f64, low: &'static str, high: &'static str| if v < 0.34 { low } else if v > 0.66 { high } else { "" };
    let across = side(s.x + s.w / 2.0, "left", "right");
    let words = match (side(s.y + s.h / 2.0, "top", "bottom"), across) {
        ("", "") => "in the middle of the picture".to_string(),
        ("", a) => format!("on the {a} of the picture"),
        (d, "") => format!("at the {d} of the picture"),
        (d, a) => format!("at the {d} {a} of the picture"),
    };
    let at = |x: f64, y: f64| format!("x {} y {}", num(round(x * p.width)), num(round(y * p.height)));
    Some(if s.w > 0.0 || s.h > 0.0 { format!("{words}, from {} to {}", at(s.x, s.y), at((s.x + s.w).min(1.0), (s.y + s.h).min(1.0))) } else { format!("{words}, around {}", at(s.x, s.y)) })
}
/// Everything that says what a note is about, except its own words.
fn about(p: &Project, s: Option<&Scene>, w: &Wish) -> String {
    let mut l = vec![];
    if let (Some(s), Some(t)) = (s, w.t) { l.push(format!("at {} s of the scene", fixed(drawn_at(s, t), 1))) }
    if let (Some(s), Some(e)) = (s, &w.element) { l.push(format!("on {}", labelled(s, e))) }
    l.extend(place(p, w));
    if let Some(q) = w.words.as_ref().filter(|q| !q.text.trim().is_empty()) { l.push(if q.act { format!("about the words “{}” in its description", q.text) } else { format!("while the voice says “{}”", q.text) }) }
    l.join(", ")
}
/// What Claude is told.
pub fn told(p: &Project, s: Option<&Scene>, l: &[Wish]) -> String {
    let one = |w: &Wish| { let a = about(p, s, w); if a.is_empty() { w.text.trim().to_string() } else { format!("{}\n   Where: {a}.", w.text.trim()) } };
    match l {
        [w] => one(w).replace("\n   Where", "\nWhere"),
        _ => format!("They left {} notes. Do every one of them:\n{}", l.len(), l.iter().enumerate().map(|(i, w)| format!("{}. {}", i + 1, one(w))).collect::<Vec<_>>().join("\n")),
    }
}
/// The same for the conversation that the person can read.
pub fn said(l: &[Wish]) -> String { head(&l.iter().map(|w| w.text.trim()).collect::<Vec<_>>().join(". ").replace("..", "."), 4000) }

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    fn film() -> Project { Project::read(&serde_json::from_str(include_str!("../../examples/the-3-am-cringe-replay/project.json")).unwrap()).unwrap() }
    fn wish(v: serde_json::Value) -> Wish { let mut w = json!({"id": "w", "at": 0, "sceneId": "scene-002", "text": "closer", "state": "written"}); w.as_object_mut().unwrap().extend(v.as_object().unwrap().clone()); serde_json::from_value(w).unwrap() }
    #[test]
    fn says_where_and_when() {
        let p = film();
        let s = p.scene("scene-002");
        assert_eq!(told(&p, s, &[wish(json!({}))]), "closer");
        assert_eq!(told(&p, s, &[wish(json!({"t": 1.24, "element": "brain", "spot": {"x": 0.8, "y": 0.1, "w": 0, "h": 0}}))]), "closer\nWhere: at 1.2 s of the scene, on “The guard brain” (element id brain, group), at the top right of the picture, around x 864 y 192.");
        let two = told(&p, s, &[wish(json!({"spot": {"x": 0.3, "y": 0.4, "w": 0.4, "h": 0.2}})), wish(json!({"text": " slower ", "words": {"from": 1, "to": 3, "text": "thinks it's protecting"}}))]);
        assert_eq!(two, "They left 2 notes. Do every one of them:\n1. closer\n   Where: in the middle of the picture, from x 324 y 768 to x 756 y 1152.\n2. slower\n   Where: while the voice says “thinks it's protecting”.");
        assert_eq!(said(&[wish(json!({})), wish(json!({"text": "slower."}))]), "closer. slower.");
    }
    #[test]
    fn a_moment_is_told_in_the_time_of_the_drawing() {
        let mut p = film();
        // Drawn for 3.5 s and stretched to 7: two seconds in, its first second is seen.
        p.scenes[1].duration = 7.0;
        assert!(told(&p, p.scene("scene-002"), &[wish(json!({"t": 2.0}))]).contains("at 1.0 s"));
    }
}
