//! Ideas for someone who has none: a few stories to choose from, each in the size of the film.
use crate::claude::{Handle, run};
use crate::fail::{Res, no};
use crate::files::{read_json, remove, uid};
use crate::looks::look;
use crate::model::shaped;
use crate::results;
use crate::shape::{Shape, list, obj};
use crate::shape::Shape::Words;
use crate::variety::{self, Past};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;

pub const HOW_MANY: usize = 5;
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Idea { pub title: String, pub hook: String, pub story: String }
#[derive(Deserialize)]
struct Ideas { ideas: Vec<Idea> }
static IDEAS: LazyLock<Shape> = LazyLock::new(|| obj(vec![("ideas", list(obj(vec![("title", Words(2, 80)), ("hook", Words(8, 240)), ("story", Words(40, 1200))]), 3, 8))]));

fn prompt(style: &str, seconds: f64, wish: &str, before: &[Past], lesson: &str) -> String {
    let s = look(style);
    let wish = if wish.trim().is_empty() { "They gave no direction.".to_string() } else { format!("What they have so far, or what it should be about:\n<<<\n{}\n>>>", wish.trim()) };
    let had = if before.is_empty() { String::new() } else { format!("\nTheir last films. Do not come near them, not in subject, not in form:\n{}\n", before.iter().map(|b| format!("- {}", b.title)).collect::<Vec<_>>().join("\n")) };
    let lesson = if lesson.is_empty() { String::new() } else { format!("\n{}\n", lesson.trim()) };
    format!(r#"Someone wants to make a short animated film and has no story yet. Write {HOW_MANY} ideas into ideas.json. Load the skills reel:storytelling and reel:hook first.

The film is {seconds} seconds long, in the look “{name}”.
{wish}
{had}{lesson}
Each idea is a different kind of story with a different place, person and way of ending. At most one is strange or impossible. Others are a small true-to-life mystery, a choice that costs something, something funny, something that happened in a trade or a family. No buttons, mirrors, stopped clocks, simulations or dreams, and nobody wakes up.

Each one has a rule that causes everything, three to five things people do with their hands, and an end that can be seen. It has to fit into {seconds} seconds.

{{ "ideas": [ {{ "title": "under six words", "hook": "the odd, true thing the first second shows, in one sentence", "story": "what happens from start to end, in 50 to 90 plain words, with the ending" }} ] }}

Then reply only DONE."#, seconds = crate::js::num(seconds), name = s.name)
}
/// Asks Claude for ideas, in a folder of its own that is gone afterwards.
pub fn think(style: &str, seconds: f64, wish: &str) -> Res<Vec<Idea>> {
    let dir = std::env::temp_dir().join(format!("reel-ideas-{}", uid(4)));
    std::fs::create_dir_all(&dir)?;
    let r = run(&dir, &prompt(style, seconds, wish, &variety::recent(""), &results::lesson()), None, false, &Handle::default(), |_| {}, |_| {});
    let got = read_json(&dir.join("ideas.json")).and_then(|v| shaped::<Ideas>(&IDEAS, &v));
    remove(&dir);
    match got {
        Ok(l) => Ok(l.ideas.into_iter().take(HOW_MANY).collect()),
        Err(_) if r.reason == "signed-out" => no("Claude Code needs you to sign in again. Open Settings to do that."),
        Err(_) if r.reason == "limit" => no("Your Claude plan has reached its usage limit for now."),
        Err(e) => { crate::files::log(format!("Ideas: {e}")); no("No ideas came back. Try again.") }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ideas_learn_from_earlier_films_when_there_are_any() {
        let ask = |lesson: &str| prompt("silhouette", 30.0, "", &[], lesson);
        assert!(ask("\n\nHOW THEIR FILMS DID").contains("They gave no direction.\n\nHOW THEIR FILMS DID\n\nEach idea"), "{}", ask("\n\nHOW THEIR FILMS DID"));
        assert!(ask("").contains("They gave no direction.\n\nEach idea"));
    }
}
