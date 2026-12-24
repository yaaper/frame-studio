//! Keeps a new film from being built like the ones before it. The look may stay the same: what counts is the title, the opening, the story and the ending.
use crate::model::{Board, Brief, Direction, Project};
use crate::store;

/// How a story moves, and how it ends. The storytelling guide says what each one means.
pub const ARCS: &[&str] = &["reversal", "escalation", "search", "choice", "return", "collision", "unsolved"];
pub const ENDINGS: &[&str] = &["answer", "twist", "echo", "consequence", "open"];
/// How many earlier films a new one is compared with.
const BACK: usize = 8;

/// What is remembered of an earlier film. Films made before this was written down have empty places.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Past { pub title: String, pub hook: String, pub line: String, pub arc: String, pub ending: String }
/// Something that is too much like an earlier film, in words for Claude and in words for the person.
#[derive(Clone, Debug, PartialEq)]
pub struct Alike { pub fix: String, pub plain: String }

fn of(d: &Direction, part: &str, key: &str) -> String { d.get(part).and_then(|v| v.get(key)).and_then(|v| v.as_str()).unwrap_or("").trim().to_string() }
pub fn past(name: &str, d: Option<&Direction>) -> Past {
    let get = |part: &str, key: &str| d.map(|d| of(d, part, key)).unwrap_or_default();
    Past { title: name.trim().into(), hook: get("hook", "kind").to_lowercase(), line: get("hook", "line"), arc: get("arc", "kind").to_lowercase(), ending: get("arc", "ending").to_lowercase() }
}
/// The films made last, newest first.
pub fn recent(id: &str) -> Vec<Past> {
    let mut l: Vec<Project> = store::others(id).into_iter().filter(|p| p.scenes.iter().any(|s| s.rev > 0)).collect();
    l.sort_by(|a, b| b.created_at.total_cmp(&a.created_at));
    l.iter().take(BACK).map(|p| past(&p.name, p.direction.as_ref())).collect()
}
/// Plain words to compare. Every number counts as the same, so “3 ways” and “5 ways” are one form.
fn words(s: &str) -> Vec<String> {
    s.split(|c: char| c.is_whitespace() || (c.is_ascii_punctuation() && c != '\'') || "“”„…–—".contains(c)).filter(|w| !w.is_empty()).map(|w| if w.chars().all(|c| c.is_ascii_digit()) { "#".into() } else { w.to_lowercase() }).collect()
}
fn same_form(a: &str, b: &str) -> bool {
    let (a, b) = (words(a), words(b));
    if a.is_empty() || a == b { return !a.is_empty() }
    a.len() > 2 && b.len() > 2 && (a[..2] == b[..2] || a[a.len() - 2..] == b[b.len() - 2..])
}
/// What a new plan has too much in common with the films before it. What the person wrote themselves is never held against them.
pub fn alike(brief: &Brief, board: &Board, d: &Direction, before: &[Past]) -> Vec<Alike> {
    let title = board.title.clone().filter(|t| !t.trim().is_empty()).or_else(|| d.get("title").and_then(|t| t.as_str()).map(String::from)).unwrap_or_default();
    let new = past(&title, Some(d));
    let mut out = vec![];
    if brief.title.trim().is_empty() { if let Some(b) = before.iter().find(|b| same_form(&b.title, &title)) {
        out.push(Alike { fix: format!("storyboard.json and creative-direction.json: the title “{title}” is built like “{}”, a recent film of this person. Give it another form, not only another word", b.title), plain: format!("its title is built like “{}”", b.title) });
    } }
    let (line, story) = (words(&new.line), words(&brief.story));
    let own = !line.is_empty() && story.windows(line.len()).any(|w| w == line);
    if own { return out }
    if let Some(b) = before.iter().find(|b| line.len() > 2 && words(&b.line).get(..3) == Some(&line[..3])) {
        out.push(Alike { fix: format!("creative-direction.json: hook.line begins like the one of “{}” (“{}”). Begin with other words", b.title, b.line), plain: format!("it begins with the words of “{}”", b.title) });
    }
    let same = |a: &str, b: &str| !a.is_empty() && a == b;
    if let Some(b) = before.iter().find(|b| same(&new.hook, &b.hook) && same(&new.arc, &b.arc) && same(&new.ending, &b.ending)) {
        out.push(Alike { fix: format!("This film opens, moves and ends like “{}”: {}, {}, {}. Change at least one of them in the story itself, not only in creative-direction.json", b.title, new.hook, new.arc, new.ending), plain: format!("it opens, moves and ends like “{}”", b.title) });
    } else if before.len() > 1 && before[..2].iter().all(|b| same(&new.hook, &b.hook)) {
        out.push(Alike { fix: format!("creative-direction.json: the last two films opened on the same kind of hook, {}. Open this one on another kind", new.hook), plain: "it opens the same way as your last two films".into() });
    }
    out
}
/// The shape of the story has to be written down, or later films cannot be compared with this one.
pub fn unnamed(d: &Direction) -> Vec<String> {
    [("kind", ARCS), ("ending", ENDINGS)].into_iter().filter(|(k, l)| !l.contains(&of(d, "arc", k).to_lowercase().as_str())).map(|(k, l)| format!("creative-direction.json: arc.{k} must be one of {}", l.join(", "))).collect()
}
/// For the person, when a film stays close to another one after all.
pub fn note(l: &[Alike]) -> String {
    format!("This film is close to one you already made: {}. Films that feel alike lose viewers, and some platforms do not pay for them. Ask for another title, opening or ending if it should stand apart.", l.iter().map(|a| a.plain.as_str()).collect::<Vec<_>>().join(", and "))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{BOARD, shaped};
    use serde_json::json;
    fn before(title: &str, hook: &str, line: &str, arc: &str, ending: &str) -> Past { Past { title: title.into(), hook: hook.into(), line: line.into(), arc: arc.into(), ending: ending.into() } }
    fn plan(title: &str, hook: &str, line: &str, arc: &str, ending: &str) -> (Board, Direction) {
        let board = shaped(&BOARD, &json!({"title": title, "scenes": [{"id": "scene-001", "name": "A", "description": "B", "duration": 4}]})).unwrap();
        (board, json!({"title": title, "logline": "", "hook": {"kind": hook, "line": line}, "arc": {"kind": arc, "ending": ending}}).as_object().unwrap().clone())
    }
    fn brief(story: &str, title: &str) -> Brief { serde_json::from_value(crate::model::brief(None).check(Some(&json!({"story": story, "title": title, "style": "x"}))).unwrap()).unwrap() }
    fn said(b: &Brief, p: &(Board, Direction), past: &[Past]) -> String { alike(b, &p.0, &p.1, past).iter().map(|a| a.fix.clone()).collect::<Vec<_>>().join(" | ") }

    #[test]
    fn titles_of_one_form_are_found() {
        for (a, b) in [("The last train", "The last letter"), ("5 ways to lie", "3 ways to win"), ("Why did I run?", "Why did she stay?"), ("How Anna got lost", "Why Ben got lost"), ("Gone", "gone!")] { assert!(same_form(a, b), "{a} / {b}") }
        for (a, b) in [("The last train", "The strangest marathon"), ("Gone", "Found"), ("The storm", "The door"), ("", ""), ("கடைசி ரயில் வண்டி", "காணாமல் போன பணம்")] { assert!(!same_form(a, b), "{a} / {b}") }
    }
    #[test]
    fn a_plan_like_an_earlier_film_is_named() {
        let b = brief("Somebody finds a wet suitcase", "");
        let old = [before("The last train", "confession", "I took it. All of it.", "reversal", "twist"), before("Low tide", "missing thing", "", "search", "open")];
        assert_eq!(said(&b, &plan("A wet suitcase", "contradiction", "It was dry inside.", "reversal", "twist"), &old), "", "two of three may be the same");
        assert!(said(&b, &plan("A wet suitcase", "Confession", "Nobody asked me.", "reversal", "twist"), &old).contains("ends like “The last train”"));
        assert!(said(&b, &plan("The last suitcase", "contradiction", "It was dry.", "search", "echo"), &old).contains("built like “The last train”"));
        assert!(said(&b, &plan("A wet suitcase", "contradiction", "I took it, and ran.", "search", "echo"), &old).contains("Begin with other words"));
    }
    #[test]
    fn one_kind_of_opening_is_not_used_three_times_in_a_row() {
        let b = brief("Somebody finds a wet suitcase", "");
        let twice = [before("One", "confession", "", "search", "open"), before("Two", "confession", "", "choice", "echo"), before("Three", "challenge", "", "", "")];
        assert!(said(&b, &plan("A wet suitcase", "confession", "", "return", "answer"), &twice).contains("last two films"));
        assert_eq!(said(&b, &plan("A wet suitcase", "challenge", "", "return", "answer"), &twice), "");
        assert_eq!(said(&b, &plan("A wet suitcase", "confession", "", "return", "answer"), &twice[..1]), "");
    }
    #[test]
    fn what_the_person_wrote_is_theirs() {
        let old = [before("The last train", "confession", "I took it. All of it.", "reversal", "twist")];
        let same = plan("The last bus", "confession", "I took it. All of it.", "reversal", "twist");
        assert_eq!(said(&brief("I took it, all of it. Then I hid the rest under the bridge.", "The last bus"), &same, &old), "");
        assert_eq!(alike(&brief("I took it, all of it. Then I hid the rest.", ""), &same.0, &same.1, &old).len(), 1, "only the title is Claude's");
    }
    #[test]
    fn films_without_these_notes_compare_by_title_only() {
        let old = [past("Low tide", None), past("High tide", None)];
        let b = brief("Somebody finds a wet suitcase", "");
        assert_eq!(said(&b, &plan("A wet suitcase", "", "", "", ""), &old), "");
        assert_eq!(unnamed(&plan("A", "", "", "", "").1).len(), 2);
        assert!(unnamed(&plan("A", "", "", "Search", "open").1).is_empty());
    }
}
