//! What goes out with a film: the words for the post, a cover, and whether to switch the AI label on.
use crate::fail::{Res, no};
use crate::files::{text, write};
use crate::js::{fixed, head};
use crate::model::{Project, Publish};
use crate::run::{ffmpeg, run};
use crate::timing::{scene_start, thumb_time};
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};

pub const MOST_TAGS: usize = 5;

/// The words Claude wrote, tidied up. Nothing when there is neither a title nor a description.
pub fn tidy(v: &Value) -> Option<Publish> {
    let say = |k: &str| v[k].as_str().unwrap_or("").trim().to_string();
    let line = |k: &str, max| head(&say(k).split_whitespace().collect::<Vec<_>>().join(" "), max);
    let raw: Vec<&str> = match &v["tags"] {
        Value::Array(l) => l.iter().filter_map(Value::as_str).collect(),
        Value::String(s) => s.split(|c: char| c == ',' || c.is_whitespace()).collect(),
        _ => vec![],
    };
    let mut tags: Vec<String> = vec![];
    for t in raw {
        let t = head(&t.chars().filter(|c| *c == '_' || !(c.is_whitespace() || c.is_control() || c.is_ascii_punctuation())).collect::<String>(), 40);
        if !t.is_empty() && !tags.iter().any(|x| x.to_lowercase() == t.to_lowercase()) && tags.len() < MOST_TAGS { tags.push(t) }
    }
    let p = Publish { title: line("title", 100), description: head(&say("description"), 2000), tags, question: line("question", 200), cover: None };
    p.has_words().then_some(p)
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Label { pub needed: bool, pub text: String }
/// Whether the film holds something made by AI that sounds real. The app knows its own voice, not where a recording came from.
pub fn label(p: &Project) -> Label {
    let heard = |k: &str| !p.muted_tracks.iter().any(|t| t == k);
    let voices: Vec<_> = p.audio.iter().filter(|a| a.kind == "narration" && !a.muted && heard("narration")).collect();
    let made = voices.iter().any(|a| a.name.starts_with("Voice: "));
    let brought = voices.iter().any(|a| !a.name.starts_with("Voice: ")) || p.layers.iter().any(|l| l.kind == "image" && !l.hidden);
    let text = if made { "Switch the AI label on when you post this film. Its voice was made by a computer, and some platforms stop recommending films that sound real and are not labelled." }
        else if brought { "Clearly drawn animation usually needs no AI label. If a recording or picture you added was made with AI and seems real, switch the label on." }
        else { "Clearly drawn animation without a computer voice usually needs no AI label. Rules change, so check the platform you post to." };
    Label { needed: made, text: text.into() }
}

/// The files that belong to a video: its cover and its words.
pub fn beside(video: &Path) -> (PathBuf, PathBuf) {
    let name = video.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or_default();
    (video.with_file_name(format!("{name} cover.jpg")), video.with_file_name(format!("{name}.txt")))
}
fn words(p: &Project, k: &Publish, cover: &str) -> String {
    let tags = k.tags.iter().map(|t| format!("#{t}")).collect::<Vec<_>>().join(" ");
    let about = [k.description.as_str(), &tags].into_iter().filter(|s| !s.is_empty()).collect::<Vec<_>>().join("\n\n");
    let title = if k.title.is_empty() { &p.name } else { &k.title };
    let mut out = format!("TITLE\n{title}\n\nDESCRIPTION\n{about}\n");
    if !k.question.is_empty() { out += &format!("\nFIRST COMMENT\n{}\n", k.question) }
    out + &format!("\nBEFORE YOU POST\n- {}\n- Cover: {cover}\n", label(p).text)
}
/// The moment the cover is taken from. Without a choice it is the first frame, which every film composes with care.
pub fn cover_at(p: &Project) -> f64 {
    let Some((c, s)) = p.publish.as_ref().and_then(|k| k.cover.as_ref()).and_then(|c| p.scene(&c.scene_id).map(|s| (c, s))) else { return 0.0 };
    scene_start(p, &s.id) + thumb_time(s.duration, p.fps, c.frame as usize)
}
/// Saves the cover and the words next to a finished video. The cover is a frame of that very video.
pub fn save(p: &Project, video: &Path) -> Res<Vec<String>> {
    let (cover, post) = beside(video);
    // A quarter of a frame early, so rounding never lands on the frame after it.
    let t = (cover_at(p) - 0.25 / p.fps).max(0.0);
    let half = cover.with_file_name(format!(".{}.part.jpg", crate::files::uid(3)));
    let r = run(ffmpeg(), &["-v", "error", "-y", "-ss", &fixed(t, 4), "-i", &text(video), "-frames:v", "1", "-update", "1", "-q:v", "2", &text(&half)]);
    if r.code != 0 || !half.exists() { crate::files::remove(&half); return no(format!("The cover could not be made. {}", head(r.err.trim(), 200))) }
    std::fs::rename(&half, &cover)?;
    let mut out = vec![text(&cover)];
    if let Some(k) = p.publish.as_ref().filter(|k| k.has_words() || post.exists()) { write(&post, words(p, k, &crate::files::base_name(&text(&cover))))?; out.push(text(&post)) }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{Audio, Cover};
    use serde_json::json;
    fn film() -> Project { Project::read(&serde_json::from_str(include_str!("../../examples/the-3-am-cringe-replay/project.json")).unwrap()).unwrap() }

    #[test]
    fn tidies_what_claude_wrote() {
        let k = tidy(&json!({"title": " A  wet\nsuitcase ", "description": "It was dry.\n\nInside.", "tags": ["#true story", "Sea", "sea", "a,b", "கடைசி", "five", "six"], "question": "Would you open it?"})).unwrap();
        assert_eq!(k.title, "A wet suitcase");
        assert_eq!(k.description, "It was dry.\n\nInside.");
        assert_eq!(k.tags, ["truestory", "Sea", "ab", "கடைசி", "five"], "at most five, none twice, no signs");
        assert_eq!(tidy(&json!({"title": "A", "tags": "#one, #two three"})).unwrap().tags, ["one", "two", "three"]);
        for bad in [json!({}), json!(null), json!([1]), json!({"title": 4, "tags": ["x"]}), json!({"title": "  "})] { assert_eq!(tidy(&bad), None, "{bad}") }
        let long = tidy(&json!({"title": "x".repeat(300), "description": "y".repeat(9000)})).unwrap();
        // What is stored has to pass the check that every film goes through.
        assert!(Project { publish: Some(long), ..film() }.checked().is_ok());
        assert_eq!(Project { publish: Some(k.clone()), ..film() }.checked().unwrap().publish, Some(k));
    }
    #[test]
    fn asks_for_the_label_when_the_voice_is_made() {
        let mut p = film();
        assert!(!label(&p).needed);
        let clip = |name: &str| Audio { kind: "narration".into(), name: name.into(), muted: false, ..p.audio[0].clone() };
        let (own, made) = (clip("me.wav"), clip("Voice: hello"));
        p.audio.push(own);
        assert!(!label(&p).needed && label(&p).text.contains("recording"));
        p.audio.push(made);
        assert!(label(&p).needed);
        p.muted_tracks = vec!["narration".into()];
        assert!(!label(&p).needed, "a voice nobody hears needs no label");
    }
    #[test]
    fn the_cover_follows_its_scene() {
        let mut p = film();
        assert_eq!(cover_at(&p), 0.0);
        let k = |scene: &str, frame| Some(Publish { cover: Some(Cover { scene_id: scene.into(), frame }), ..Publish::default() });
        p.publish = k("scene-002", 0);
        assert_eq!(cover_at(&p), p.scenes[0].duration);
        p.publish = k("scene-002", 6);
        assert!(cover_at(&p) > p.scenes[0].duration && cover_at(&p) < p.scenes[0].duration + p.scenes[1].duration);
        p.publish = k("scene-900", 6);
        assert_eq!(cover_at(&p), 0.0, "the scene is gone");
    }
    #[test]
    fn writes_words_a_person_can_paste() {
        let p = Project { publish: tidy(&json!({"title": "A wet suitcase", "description": "It was dry inside.", "tags": ["sea"], "question": "Would you open it?"})), ..film() };
        let t = words(&p, p.publish.as_ref().unwrap(), "x cover.jpg");
        assert!(t.starts_with("TITLE\nA wet suitcase\n\nDESCRIPTION\nIt was dry inside.\n\n#sea\n\nFIRST COMMENT\nWould you open it?\n\nBEFORE YOU POST\n- "), "{t}");
        assert_eq!(beside(Path::new("/v/My film 2.mp4")), (PathBuf::from("/v/My film 2 cover.jpg"), PathBuf::from("/v/My film 2.txt")));
    }
}
