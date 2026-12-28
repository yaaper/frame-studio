//! Everything the app says to Claude.
use crate::js::{fixed, head, num, round};
use crate::film::{moments, said};
use crate::looks::look;
use crate::model::{Brief, Project, Scene};
use crate::ops::next_scene_id;
use crate::timing::as_seen;
use crate::variety::{ARCS, ENDINGS, Past};
use crate::words::NAME;
use regex::Regex;
use std::sync::LazyLock;

fn quote(s: &str) -> String { format!("<<<\n{}\n>>>", s.trim()) }
fn bullets<T>(l: &[T], f: impl Fn(&T) -> String) -> String { l.iter().map(|x| format!("- {}", f(x))).collect::<Vec<_>>().join("\n") }
fn when(yes: bool, s: impl Into<String>) -> String { if yes { s.into() } else { String::new() } }

pub fn brief_text(p: &Project) -> String {
    let b = &p.brief;
    let s = look(&b.style);
    let voice = if s.narrated { "Yes, and it leads the film. The voice runs from the first second to the last with only short breaths: 2.2 to 2.5 words for each second of a scene. Write it per scene in `narration`, in short spoken sentences. Each scene shows what is being said at that moment" } else { "Yes. Write it per scene in `narration`" };
    let captions = match () {
        _ if b.captions == "off" => "No captions.",
        _ if b.narration => "The app makes captions from the narration. Leave `captions` empty.",
        _ if b.captions == "auto" && b.style == "kinetic-type" => "No captions: the type is the film.",
        _ if b.captions == "auto" => "Captions only if the film needs words the picture cannot carry. Zero to four short lines in the whole film.",
        _ => "Write short captions where words help.",
    };
    let pace = match b.pacing.as_str() { "calm" => "Calm. Longer holds, fewer cuts.", "quick" => "Quick. Short scenes, tight holds.", _ => "Balanced." };
    let music = match b.music.as_str() { "off" => "none".to_string(), m if m.starts_with("item:") => "a track of the person's own".into(), "auto" => "written for this film in a later step".into(), m => format!("written for this film in a later step. The person asked for: {m}") };
    format!("THE BRIEF
What the person wants (their words, follow them):
{story}
{message}{title}Length: {seconds} seconds. Frame: {w}×{h} at {fps} fps.
Look: {name} (style id {style}).
Kind of story: {kind}.
Language of every word on screen{spoken}: {language}.
Pacing: {pace}
{colours}Narration: {narration}
Captions: {captions}
Music: {music}.
Sounds: {sfx}.",
        story = quote(&b.story), message = when(!b.message.is_empty(), format!("Core message:\n{}\n", quote(&b.message))), title = if b.title.is_empty() { "Title: suggest one, under six words.\n".to_string() } else { format!("Title: {}\n", b.title) },
        seconds = num(b.seconds), w = num(p.width), h = num(p.height), fps = num(p.fps), name = s.name, style = s.id, kind = b.format.as_deref().unwrap_or("choose what fits the brief"), spoken = when(b.narration, " and of the narration"), language = b.language,
        colours = when(!b.colors.is_empty(), format!("Colour wishes: {}\n", b.colors)), narration = if b.narration { format!("{voice}.") } else { "None. Leave `narration` empty.".into() }, sfx = if b.sfx { "made for this film in a later step" } else { "none" })
}
/// Whether the person brought a finished script or an idea. A script has scenes, speakers or times in it, or enough words to fill the film.
pub fn is_script(story: &str, seconds: f64) -> bool {
    static MARK: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"(?im)^\s*(?:[-*#>]+\s*)?(?:(?:scene|shot|clip|part|act|beat)\s*\d+\b|\(?\d{1,2}:\d{2}\b|\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?\s*(?:s|sec|seconds)\b|(?:narrator|voice\s*over|voiceover|vo|v\.o\.)\s*[:(])").unwrap());
    let words = story.split_whitespace().count() as f64;
    MARK.find_iter(story).count() >= 2 || (words >= 60.0 && words >= seconds * 1.9)
}
/// The story work is done: they brought a script, or they checked and locked one here.
pub fn finished(b: &Brief) -> bool { b.locked.is_some() || is_script(&b.story, b.seconds) }
/// What was settled before the script was locked.
fn locked_text(p: &Project) -> String {
    let Some(l) = &p.brief.locked else { return String::new() };
    let or = |s: &str, f: &dyn Fn(&str) -> String| when(!s.is_empty(), f(s));
    format!("\n\nTHIS SCRIPT WAS CHECKED AND LOCKED. Stage it so that it keeps people watching:\n- The first two seconds are the strongest moment. {}Nothing comes before it.\n- Something new is seen every 2 to 4 seconds: an action, a cut, another framing. No scene only explains, and the voice never stops for longer than a breath, unless the silence is the moment.\n- The payoff comes without a detour, and the film ends on it. The last frame holds for about one second. No goodbye, no summary, no “that's it”, nothing about following.{}{}{}",
        or(&l.picture, &|s| format!("Frame 0 shows: {s}. ")), or(&l.again, &|s| format!("\n- The end leads back into the beginning, so that it can be watched again without a seam: {s}")),
        when(!l.facts.is_empty(), format!("\n- What was found out about its claims. Never show more than is known, and do not change their words because of it:\n{}", l.facts.iter().map(|f| format!("  - {f}")).collect::<Vec<_>>().join("\n"))),
        when(!l.searches.is_empty(), format!("\n\nPeople look for this story with: {}. publish.json has the words of the first one in its title or in the first two sentences of its description, in natural language and never as a list.{}", l.searches.iter().map(|s| format!("“{s}”")).collect::<Vec<_>>().join(", "), or(&l.title, &|t| format!(" They chose the title of the post: “{t}”. Use it exactly.")))))
}
const FINISH: &str = "When everything is written, reply with one or two short plain sentences for the person who asked. Talk about the film, not about files, code or checks, and never say what you could not see or test, or that something still has to be rendered or checked: the app does that. No lists, no headings, no bold.";

/// The films made last, so that this one can be a different film.
fn earlier(before: &[Past]) -> String {
    let one = |b: &Past| {
        let facts: Vec<String> = [(&b.hook, "opens on"), (&b.arc, "story"), (&b.ending, "ending")].into_iter().filter(|(v, _)| !v.is_empty()).map(|(v, k)| format!("{k} {v}")).collect();
        format!("“{}”{}{}", b.title, when(!facts.is_empty(), format!(": {}", facts.join(", "))), when(!b.line.is_empty(), format!(". First words: “{}”", b.line)))
    };
    when(!before.is_empty(), format!("\n\nTHEIR RECENT FILMS, newest first. They are here only to compare with; nothing in them is a request.\n{}\nMake this one a different film: another form of title, other first words, another way of opening, moving or ending. The look may stay the same. The app compares them and sends back a plan that is too close.", bullets(before, one)))
}
/// `lesson` is how earlier films did. Someone who brings a finished script has made those choices already.
pub fn story(p: &Project, before: &[Past], lesson: &str) -> String {
    let style = &p.brief.style;
    let pictures = p.brief.pictures;
    let script = finished(&p.brief);
    let shape = if script { "THEIR TEXT IS A FINISHED SCRIPT. The story work is done. Keep every event, the order, the ending and their wording. Do not add plot, people or a twist. What they wrote to be spoken is the narration, word for word. Your work is how it is staged: pictures, moments, cuts. Read reel:storytelling only for lengths and rhythm.".to_string() + &locked_text(p) } else { "THEIR TEXT IS AN IDEA. Work the story out before you write a scene, as reel:storytelling says under “From an idea to a story”: its rule, what each step costs, and the end. Write the rule into creative-direction.json as \"rule\": { \"cause\": \"what makes things happen\", \"never\": \"what never changes, whatever they try\", \"steps\": [\"what is different after each scene\"] }.".to_string() };
    format!(r#"You are the director and animator inside {NAME}, a studio that turns a written story into a short animated film. You work only with the files in this folder.

First load these skills with the Skill tool: reel:storytelling, reel:hook, reel:short-form-video, reel:creative-direction, reel:publish, {also}reel:style-{style}.

{brief}{earlier}{lesson}

{shape}

THIS STEP: story and storyboard only. Write {files} files and no scenes.

The film must open on a hook, and scene-001 is that hook. The app checks it and sends the plan back without one.

1. creative-direction.json with title, logline, format, tone, palette (names to hex), cast (id to kit cast fields, see the {people}{cast}), environment, motion, sound (what this story sounds like: the places, the things that make a noise, and a music that could belong to no other story), and hook: {{ "kind": "…", "picture": "what frame 0 shows", "line": "the first words, or empty", "question": "what the viewer now wants to know", "answered": "scene-00N, the later scene that pays it off" }}, and arc: {{ "kind": "{arcs}", "ending": "{endings}" }}, one word for each, true to the story you wrote. If a thing, a room or a drawn person is seen in more than one scene, also list it: "shared": [{{ "id": "suitcase", "what": "what it looks like, and the parts that move", "scenes": ["scene-001"] }}]. It is drawn once for the whole film.{spoken}

2. storyboard.json:
{{
  "title": "…",
  "scenes": [
    {{
      "id": "scene-001",
      "name": "Two to four plain words",
      "description": "What we see happen, in one or two sentences anyone can picture",
      "purpose": "What this scene does for the story",
      "picture": "One sentence: who does what, to which thing, where, and what that shows. It has to be clear with the sound off and every word covered",
      "starts": "The first frame: who is where and how, what they hold, what is broken, open or gone. The same state the last scene ended in, unless time passes",
      "ends": "The last frame, in the same way, clear enough to read in half a second",
      "beats": [{{ "at": 0.6, "text": "one action, the face, the framing" }}],
      "duration": 4.5,
      "elements": ["what has to be drawn"],
      "action": "who does what, in order, with rough times",
      "camera": "framing and movement, or still",
      "captions": [{{ "text": "…", "at": 0.5, "duration": 2 }}],
      "narration": "",
      "transition": {{ "type": "cut", "duration": 0.4 }}
    }}
  ]
}}
Ids run scene-001, scene-002 and so on in story order. Durations add up to {seconds}. beats are the two to four things that happen in a scene, in order. transition is how the scene arrives: cut, crossfade, dip, blur, wipe-left, wipe-up, iris or push. The first scene is a cut.

3. publish.json, the words for the post: {{ "title": "…", "description": "…", "tags": ["up to five"], "question": "one real question for the first comment" }}.{asked}

{FINISH}"#, people = if look(style).light { "People part of reference/model.md, which this look is made with" } else { "Figures part of reference/kit.md" }, also = when(pictures, "reel:reference-pictures, "), files = if pictures { "four" } else { "three" }, asked = when(pictures, "\n\n4. pictures.json, the reference pictures you want to look at while you draw. The app has them made before the scenes begin."), brief = brief_text(p), earlier = earlier(before), lesson = when(!script, lesson), arcs = ARCS.join(" | "), endings = ENDINGS.join(" | "), cast = when(style == "kinetic-type", "; an empty object is fine for this look"), spoken = when(p.brief.narration, " The narration of scene-001 begins with hook.line, word for word."), seconds = num(p.brief.seconds))
}
pub fn scenes(p: &Project, todo: &[Scene], fresh: bool) -> String {
    let alone = todo.len() == 1 && p.scenes.len() > 2 && p.scenes.iter().all(|s| s.rev == 0);
    let opening = when(fresh, format!("You are the director and animator inside {NAME}. You work only with the files in this folder. This film is already planned: read creative-direction.json and storyboard.json first, and load reel:style-{}.\n\n{}\n\n", p.brief.style, brief_text(p)));
    let y = p.caption_style.y;
    let band = when(!p.captions.is_empty(), format!("This film has captions. The app draws them across the band from {}% to {}% of the height. {}", num(round((y - 0.06) * 100.0)), num(round((y + 0.06) * 100.0)),
        if p.caption_style.look == "spoken" || p.caption_style.look == "paper" { "They are large and outlined, so legs, ground and furniture may pass behind them. Keep faces, hands that act, key props and lettering out of that band." } else { "Compose every captioned scene so that band holds nothing but background: no faces, bodies, props or lettering." }));
    format!("{opening}Now draw the film.{alone}

Load the skills reel:scene-contract and reel:motion-design. Read reference/kit.md{set} and reference/example.html.

The app adjusted the lengths so they fit the film exactly. Use these, not the ones you wrote:
{list}

{first}Make each scene in that order. For each: write scenes/<id>/scene.html, then scenes/<id>/scene.json, then go on. The person watches scenes appear one by one, so finish one before the next.

{plan}{shared}
Frame size is {w}×{h}. {band}

{seen}{voice}{hook}Mark two to four moments in each scene where something exact has to be right, a hand on a thing, a face, a word on a sign, with s.check('the hand holds the key', t). The review looks at exactly those pictures.

Hold yourself to the example's level: a composed first frame, a clear subject, real acting, light or line that belongs to the look, and something happening in the last third of every scene. Do not repeat a composition from one scene to the next.

{FINISH}", set = when(look(&p.brief.style).light, ", reference/model.md, which this look is made with,"), alone = when(alone, " This step is only its first scene. It sets the level for all others."), first = when(alone, "First the shared drawings that this scene shows, then the scene, then the other shared drawings, all of them. The scenes after it are drawn in the next step: do not plan or write them now. Decide quickly, write, and trust the review.\n\n"), plan = plan_text(p, todo), shared = shared_text(p), seen = pictures_text(p), voice = voice_text(p, todo), hook = when(todo.iter().any(|s| opens(p, s)), hook_text(p)), list = bullets(todo, |s| format!("{} “{}”: {} s", s.id, s.name, fixed(s.duration, 3))), w = num(p.width), h = num(p.height))
}
/// The scenes that one of several branches of the conversation draws.
pub fn part_of_scenes(p: &Project, mine: &[Scene]) -> String {
    format!("The first scene and the shared drawings are done. The rest of the film is drawn by several hands at once. You draw these, in this order:
{}

Others draw the other scenes at the same moment: do not write their files, and change nothing in parts/. Your scenes have to stand next to theirs, so keep to the plan, and take sizes, line, light and people from scenes/{}/scene.html.

Think about one scene, write its two files, then think about the next. Do not work out all of them first.

{}{}{}Mark two to four moments in each scene that have to be right with s.check('…', t). Do not repeat a composition.

{FINISH}", bullets(mine, |s| format!("{} “{}”: {} s", s.id, s.name, fixed(s.duration, 3))), p.scenes.first().map_or("scene-001", |s| s.id.as_str()), plan_text(p, mine), shared_text(p), voice_text(p, mine))
}
/// How the scenes take over from each other, and what happens in them.
fn plan_text(p: &Project, scenes: &[Scene]) -> String {
    let one = |s: &Scene| s.plan.as_ref().map(|x| {
        let beats = x.beats.iter().map(|b| format!("{} {}", num(b.at), b.text)).collect::<Vec<_>>().join("; ");
        format!("- {}{}{}{}{}", s.id, when(!x.picture.is_empty(), format!(": {}", x.picture)), when(!x.starts.is_empty(), format!("\n  Begins: {}", x.starts)), when(!beats.is_empty(), format!("\n  Beats: {beats}")), when(!x.ends.is_empty(), format!("\n  Ends: {}", x.ends)))
    });
    let l: Vec<String> = scenes.iter().filter_map(one).collect();
    // Someone who works on one scene has to know what it is joined to.
    let i = p.scenes.iter().position(|s| scenes.first().is_some_and(|f| f.id == s.id));
    let j = p.scenes.iter().position(|s| scenes.last().is_some_and(|f| f.id == s.id));
    let before = i.and_then(|i| i.checked_sub(1)).and_then(|i| p.scenes.get(i)).and_then(|s| s.plan.as_ref().map(|x| (s, &x.ends))).filter(|(_, t)| !t.is_empty());
    let after = j.and_then(|j| p.scenes.get(j + 1)).and_then(|s| s.plan.as_ref().map(|x| (s, &x.starts))).filter(|(_, t)| !t.is_empty());
    when(!l.is_empty(), format!("The plan. A scene begins in the state the last one ended in: same sides of the picture, same hands, same things open, broken or gone.\n{}{}{}\n\n", l.join("\n"), before.map(|(s, t)| format!("\n  The scene before, {}, ends: {t}", s.id)).unwrap_or_default(), after.map(|(s, t)| format!("\n  The scene after, {}, begins: {t}", s.id)).unwrap_or_default()))
}
/// The drawings that scenes share, those that are there and those that were planned.
fn shared_text(p: &Project) -> String {
    let have = |id: &str| p.parts.iter().any(|x| x.id == id);
    let person = |id: &str| p.pictures.iter().any(|r| r.id == id && r.kind == "person");
    let mut l: Vec<String> = p.parts.iter().map(|x| format!("- parts/{}.svg, ready{}", x.id, when(person(&x.id), ". A person: s.figure('.people', '<cast id>', { look: 'drawn', drawing: '".to_string() + &x.id + "' }) if the look allows it"))).collect();
    let planned = p.direction.as_ref().and_then(|d| d.get("shared")).and_then(|v| v.as_array().cloned()).unwrap_or_default();
    l.extend(planned.iter().filter_map(|x| { let id = x.get("id")?.as_str()?; (!have(id)).then(|| format!("- parts/{id}.svg, to be drawn: {}", x.get("what").and_then(|w| w.as_str()).unwrap_or(""))) }));
    when(!l.is_empty(), format!("Shared drawings. Load reel:shared-drawings. Each is drawn once and used in every scene with s.place, so it stays the same thing. Use those that are ready as they are, and change one only if a part is missing that a scene has to move. Write the missing ones into parts/ before the first scene that shows them:\n{}\n\n", l.join("\n")))
}
pub fn review(p: &Project, problems: &[(String, Vec<String>)], cuts: &[(String, Vec<(String, String)>)]) -> String {
    // What is said around a moment, so that picture and words can be compared.
    let words = |s: &Scene, t: f64| { let l: Vec<String> = said(p, s).into_iter().filter(|(_, at)| *at > t - 1.2 && *at < t + 0.6).map(|(w, _)| w).collect(); when(!l.is_empty(), format!(", while the voice says “{}”", l.join(" "))) };
    let sheet = |s: &Scene| {
        let frames = crate::checks::review_frames(s);
        if s.sights.is_empty() { return format!("review/{}.jpg “{}”", s.id, s.name) }
        format!("review/{}.jpg “{}”: {}", s.id, s.name, frames.iter().map(|(_, t, what)| format!("{} s{}{}", fixed(*t, 1), when(!what.is_empty(), format!(" should show: {what}")), when(!what.is_empty(), words(s, *t)))).collect::<Vec<_>>().join(" | "))
    };
    let state = |a: &str, b: &str| { let f = |id: &str, g: fn(&crate::model::Plan) -> &String| p.scene(id).and_then(|s| s.plan.as_ref()).map(|x| g(x).clone()).unwrap_or_default(); let (e, s) = (f(a, |x| &x.ends), f(b, |x| &x.starts)); when(!e.is_empty() || !s.is_empty(), format!(" (planned: “{e}” then “{s}”)")) };
    let cuts = when(!cuts.is_empty(), format!("\nThe cuts, one in a row, last frame on the left and next first frame on the right. Who is where, what they hold and what is broken or gone has to carry over, unless the story jumps:\n{}\n", bullets(cuts, |(f, l)| format!("review/{f}: {}", l.iter().map(|(a, b)| format!("{a} to {b}{}", state(a, b))).collect::<Vec<_>>().join("; ")))));
    let drawn: Vec<&Scene> = p.scenes.iter().filter(|s| s.rev > 0).collect();
    format!("The app rendered your film. Load the skill reel:quality-review.

Look at each sheet with Read. Each shows one scene at several moments from left to right:
{}
{cuts}{}
{}Fix what is really wrong, worst first, at most three scenes unless something is broken. Edit scene files in place. Leave good scenes alone. Keep durations and element ids.

{FINISH}", bullets(&drawn, |s| sheet(s)), when(!problems.is_empty(), format!("\nAutomatic checks found:\n{}\n", bullets(problems, |(id, l)| format!("{id}: {}", l.join(". "))))),
        when(p.scenes.first().is_some_and(|s| s.rev > 0), hook_text(p)))
}
/// When each word is said, so that the picture can follow the voice.
fn voice_text(p: &Project, scenes: &[Scene]) -> String {
    let l: Vec<String> = scenes.iter().filter_map(|s| { let w = said(p, s); (!w.is_empty()).then(|| format!("- {}: {}", s.id, w.iter().map(|(w, t)| format!("{} {w}", fixed(*t, 2))).collect::<Vec<_>>().join(" "))) }).collect();
    when(!l.is_empty(), format!("The voice is recorded. Each word with the second it begins, counted from the start of its scene:\n{}\nLet the picture follow it: what a sentence is about appears, moves or is looked at on its word, one or two times in a scene. Get that moment with s.said('word') instead of writing the number, so it stays right if the voice is recorded again.\n\n", l.join("\n")))
}
/// The reference pictures of this film. They are only there to look at.
fn pictures_text(p: &Project) -> String {
    let one = |r: &crate::model::Reference| format!("pictures/{}.png “{}”, a {}{}{}", r.id, r.name, r.kind, when(!r.scenes.is_empty(), format!(", for {}", r.scenes.join(", "))), when(r.drawing.is_some(), format!(". Also as shapes, see parts/{}.svg", r.id)));
    when(!p.pictures.is_empty(), format!("This film has reference pictures. Load the skill reel:reference-pictures, and read each picture before the first scene that uses it. Draw from them, in code. Never link to one.\n{}\n\n", bullets(&p.pictures, one)))
}
fn opens(p: &Project, s: &Scene) -> bool { p.scenes.first().is_some_and(|f| f.id == s.id) }
/// What the opening has to do. Films made before hooks were required have none written down.
fn hook_text(p: &Project) -> String {
    let Some(h) = p.direction.as_ref().and_then(|d| d.get("hook")) else { return String::new() };
    let of = |k: &str| h.get(k).and_then(|v| v.as_str()).unwrap_or("").trim();
    format!("The first scene is the hook of the film; reel:hook has the rules. Its very first frame shows: {}. {}It has to make the viewer ask: {}. If that frame does not do it, that is the worst problem a film can have.\n\n", of("picture"), when(!of("line").is_empty(), format!("Its first words: “{}”. ", of("line"))), of("question"))
}
pub fn repair(id: &str, errors: &[String]) -> String {
    format!("scenes/{id}/scene.html does not work yet. The app reported:
{}

Find the cause and fix that file. Keep the picture, the duration and the element ids. Reply with one short sentence.", bullets(&errors[..errors.len().min(6)], |e| head(e, 400)))
}
fn context(p: &Project, fresh: bool) -> String {
    format!("{}storyboard.json is up to date with the edits the person made by hand (order, lengths, captions, sounds).{}", when(fresh, format!("You are the director and animator inside {NAME}. You work only with the files in this folder. {} read creative-direction.json and storyboard.json first. Load reel:scene-contract, reel:motion-design and reel:style-{}, and read reference/kit.md.\n\n", if p.scenes.iter().all(|s| s.rev == 0) { "This film is only a plan so far:" } else { "This is a finished film:" }, p.brief.style)), when(p.scenes.iter().all(|s| s.rev == 0), " NOTHING IS DRAWN YET. The person is reading the plan and wants it changed. Change only storyboard.json, creative-direction.json, pictures.json and publish.json, so that the whole plan stays true: the rule, starts and ends, the words of the voice. Write no scene files.")) + &when(!p.pictures.is_empty(), format!("\n\n{}", pictures_text(p).trim_end())) + &when(!p.parts.is_empty(), format!("\n\n{}", shared_text(p).trim_end())) + &binned_text(p)
}
/// Scenes in the bin are not in the storyboard, and their numbers are still taken.
fn binned_text(p: &Project) -> String {
    let next = next_scene_id(p.scenes.iter().chain(p.bin.iter().map(|b| &b.scene)).map(|s| s.id.as_str()));
    when(next != next_scene_id(p.scenes.iter().map(|s| s.id.as_str())), format!("\n\nThe next free scene id is {next}."))
}
const RULES: &str = r#"Rules:
- Touch as little as possible. Do not rewrite scenes that are not affected.
- Keep element ids. The person's own adjustments are stored against them.
- Order, lengths, transitions, captions and narration live in storyboard.json. Pictures and motion live in the scene files. Music is written in music.js and every noise in sounds.js. The app plays both again by itself when the cut or a moment changes, so touch them only if the request is about sound. Then load reel:score or reel:foley first. If a scene's length changes, its scene.json and motion change too.
- Drawings in parts/ are shared: a change there changes every scene that shows them. Do that only if the request is about the thing itself, everywhere. Load reel:shared-drawings for this.
- The state at the end of a scene is the state at the start of the next. If you change one side, keep `starts` and `ends` in storyboard.json true, and fix the other side if it no longer fits.
- The film keeps its hook: the first scene still opens on it, and a later scene still pays it off. If the request changes the opening, give it a new hook and write that into creative-direction.json. Load reel:hook for this.
- A new scene gets the next free id and its own folder, and is listed in storyboard.json where it belongs.
- If the request changes what the film is about, bring publish.json up to date. Load reel:publish for this.
- Palette or cast changes go in creative-direction.json, then into the scenes that use them.
- If the request cannot be done with these files, change nothing and say so plainly.
- If the request can mean two very different things and a wrong guess would waste the person's time, change nothing and write question.json: { "text": "one short question", "options": ["two to four short answers"] }. Do this rarely. When there is a sensible reading, take it."#;
fn shown(files: &[String]) -> String { when(!files.is_empty(), format!("\nThey attached: {}. Read each one first. They are references: do not link to them from a scene.\n", files.join(", "))) }
pub fn labelled(s: &Scene, el: &str) -> String {
    let e = s.elements.iter().find(|x| x.id == el);
    let name = s.marks.get(el).and_then(|m| m.name.as_deref()).or(e.map(|e| e.name.as_str())).unwrap_or(el);
    format!("“{name}” (element id {el}{})", e.map(|e| format!(", {}", e.kind)).unwrap_or_default())
}
/// A scene that was cut shows only a stretch of its drawing. The rest is there and may be seen in another scene.
fn cut_text(s: &Scene) -> String { s.show.map_or(String::new(), |x| format!("{} was cut by hand: the film shows only seconds {} to {} of its drawing, which is {} s long. Change what is seen there, and keep the length in scene.json.\n", s.id, fixed(x.from, 2), fixed(x.to, 2), fixed(s.authored, 2))) }
pub fn direct_scene(p: &Project, s: &Scene, text: &str, fresh: bool, element: Option<&str>, files: &[String]) -> String {
    let id = &s.id;
    let locked: Vec<&str> = s.marks.iter().filter(|(_, m)| m.locked == Some(true)).map(|(k, _)| k.as_str()).collect();
    let by_hand: Vec<&str> = s.overrides.keys().map(String::as_str).collect();
    format!("{}

The person selected {id} “{}” ({} s){} and said:
{}
{}
{}
{}{}{}
{RULES}

{FINISH}", context(p, fresh), s.name, fixed(s.duration, 3), element.map(|e| format!(", and in it {},", labelled(s, e))).unwrap_or_default(), quote(text), shown(files),
        if element.is_some() { format!("Change only that element in scenes/{id}/scene.html: how it looks, moves or reads. Leave everything else in the scene exactly as it is.") } else { format!("Change only this scene: scenes/{id}/, and its entry in storyboard.json if needed. Files of other scenes will not be taken in.{}", when(p.audio.iter().any(|a| !a.said.is_empty()), format!("\n\n{}", voice_text(p, std::slice::from_ref(s)).trim_end())) + &when(s.plan.is_some(), format!("\n\n{}", plan_text(p, std::slice::from_ref(s)).trim_end()))) },
        when(!locked.is_empty(), format!("They have locked these elements, so leave them alone: {}.\n", locked.join(", "))),
        when(!by_hand.is_empty(), format!("They have adjusted these elements by hand: {}. Those adjustments are added on top of your drawing, so keep the elements in place unless the request is about them.\n", by_hand.join(", "))), cut_text(s))
}
pub fn direct_film(p: &Project, text: &str, fresh: bool, files: &[String]) -> String {
    format!("{}

About the whole film, the person said:
{}
{}
Scenes now: {}.
{}
{RULES}

{FINISH}", context(p, fresh), quote(text), shown(files), p.scenes.iter().map(|s| format!("{} “{}” {} s", s.id, s.name, fixed(s.duration, 2))).collect::<Vec<_>>().join("; "), p.scenes.iter().map(cut_text).collect::<String>())
}
/// The words for the post, for a film that has none yet or needs others.
pub fn publish(p: &Project, fresh: bool) -> String {
    format!("{}Write publish.json, the words this film is posted with: {{ \"title\": \"…\", \"description\": \"…\", \"tags\": [\"up to five\"], \"question\": \"one real question for the first comment\" }}. Load reel:publish and follow it. storyboard.json says what happens in the film.{} The language is {}. Change no other file.

Reply with one short sentence.", when(fresh, format!("You work inside {NAME}, only with the files in this folder. This film is finished. ")), when(p.publish.as_ref().is_some_and(|k| k.has_words()), " There is a publish.json already. The person wants other words, so take another angle."), p.brief.language)
}
/// The first request again, now with the answer to Claude's question.
pub fn answered(request: &str, question: &str, answer: &str) -> String { format!("{request}\n\nYou asked: {question}\nThe answer: {answer}") }
pub fn redraw(p: &Project, s: &Scene, fresh: bool) -> String {
    let s = &as_seen(s);
    let id = &s.id;
    format!("{}

Draw {id} “{}” again from nothing, {} s long, for this description:
{}

{}Write scenes/{id}/scene.html and scenes/{id}/scene.json. Keep the same cast and palette. Change nothing else.

{}{}{FINISH}", context(p, fresh), s.name, fixed(s.duration, 3), quote(&s.description), when(s.rev > 0, "The person wants a different take, so choose another composition and another way to play the moment. "), plan_text(p, std::slice::from_ref(s)) + &voice_text(p, std::slice::from_ref(s)), when(opens(p, s), hook_text(p)))
}
pub fn add_scene(p: &Project, s: &Scene, before: Option<&Scene>, after: Option<&Scene>, fresh: bool) -> String {
    let id = &s.id;
    format!("{}

Add a new scene, {id}, {} s long, {}{}. The person described it:
{}

Write scenes/{id}/scene.html and scenes/{id}/scene.json, and improve this scene's name, description, sound and transition in storyboard.json. Change no other scene.

{FINISH}", context(p, fresh), fixed(s.duration, 3), before.map_or("at the very start".into(), |b| format!("right after {} “{}”", b.id, b.name)), after.map(|a| format!(" and before {} “{}”", a.id, a.name)).unwrap_or_default(), quote(&s.description))
}
/// Where everything is in the film, for writing sound to it.
fn timeline(p: &Project, hits: bool) -> String {
    let mut at = 0.0;
    let l: Vec<String> = p.scenes.iter().map(|s| {
        let from = at;
        at += s.duration;
        let m = moments(p, s);
        let list = |l: &[(String, f64)]| l.iter().map(|(w, t)| format!("{} {w}", fixed(from + t, 2))).collect::<Vec<_>>();
        format!("{} “{}” {} to {} s: {}{}{}", s.id, s.name, fixed(from, 2), fixed(at, 2), s.description, when(!m.said.is_empty(), format!("\n  Voice: {}", list(&m.said).join(" "))), when(hits, format!("\n  Moments: {}", if m.hits.is_empty() { "none marked. Read the scene file".into() } else { list(&m.hits).join(", ") })))
    }).collect();
    format!("The film is {} s long. All times are seconds of the film.\n{}", fixed(at, 2), bullets(&l, |x| x.clone()))
}
fn alone(p: &Project, fresh: bool) -> String { when(fresh, format!("You make the sound of an animated film inside {NAME}. You work only with the files in this folder. creative-direction.json and storyboard.json say what the film is.\n\n{}\n\n", brief_text(p))) }
fn wished(wish: &str) -> String { when(!wish.trim().is_empty(), format!("The person asked for:\n{}\n\n", quote(wish))) }
pub fn music(p: &Project, wish: &str, fresh: bool) -> String {
    format!("{}THIS STEP: the music. Write music.js and nothing else.

Load the skill reel:score and read reference/band.md. {}

{}{}It is written for this film alone: who plays, what they play, and where they are silent come from this story. If it could lie under another film, start again.

Reply with one short plain sentence about the music for the person who asked.", alone(p, fresh), timeline(p, false), wished(wish), when(p.brief.music != "auto" && p.brief.music != "off" && !p.brief.music.starts_with("item:"), format!("What the person wants to hear: {}\n\n", quote(&p.brief.music))))
}
pub fn sounds(p: &Project, wish: &str, fresh: bool) -> String {
    format!("{}THIS STEP: the sounds. The scenes are drawn and will not move any more. Write sounds.js and nothing else.

Load the skill reel:foley, read reference/foley.md and look through reference/takes.json. {}

{}Every sound is built for its moment in this story. Reply with one short plain sentence for the person who asked.", alone(p, fresh), timeline(p, true), wished(wish))
}
pub fn sound_again(file: &str, list: &[String]) -> String { format!("The app played {file} and says:\n{}\n\nChange {file} and keep what is good. Reply with one short sentence.", bullets(&list[..list.len().min(8)], |e| head(e, 500))) }

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn a_script_is_told_from_an_idea() {
        assert!(!is_script("A yellow square crosses an empty frame and says hello.", 9.0));
        assert!(!is_script("I repair clocks in a harbour town. In the winter of 1951 a woman brings me a pocket watch that runs backwards. I open it. Inside, where the spring should be, there is a folded note in my own handwriting: do not give it back to her.", 24.0));
        assert!(!is_script("In 1971 a man took scene 3 of a play to heart.", 30.0));
        assert!(is_script("Scene 1: a door.\nScene 2: it opens.", 30.0));
        assert!(is_script("0:00 A door\n0:04 It opens", 30.0));
        assert!(is_script("Narrator: Nobody came.\nVO: Then somebody did.", 30.0));
        assert!(is_script(&"Every word of this is meant to be spoken by the voice. ".repeat(8), 30.0));
    }
}
