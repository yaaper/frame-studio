//! What a film is made of, and the shapes that every film, brief and file from Claude has to have.
use crate::fail::Res;
use crate::shape::{Extra, Shape, Shape::*, list, like, maybe, named, obj, one, or_null, otherwise, text};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use serde_json::{Map, Value, json};
use std::sync::LazyLock;

pub type Fields = Vec<(&'static str, Shape)>;
pub const SCENE_ID: &str = r"\Ascene-\d{3}\z";
pub const PROJECT_ID: &str = r"\A[a-z0-9-]{4,64}\z";
pub const PROPS: &[&str] = &["position", "scale", "rotation", "opacity", "visibility", "color", "stroke", "text", "font", "fontSize", "filter", "entrance"];
pub const ENTRANCES: &[&str] = &["fade", "rise", "pop", "wipe"];
pub const TRANSITIONS: &[&str] = &["cut", "crossfade", "dip", "blur", "wipe-left", "wipe-up", "iris", "push"];
pub const AUDIO_KINDS: &[&str] = &["narration", "music", "sfx"];
pub const CAPTION_LOOKS: &[&str] = &["plain", "strip", "words", "spoken", "paper"];
pub const HIDEABLE: &[&str] = &["visual", "text"];
pub const FPS: &[f64] = &[24.0, 25.0, 30.0, 50.0, 60.0];
pub const MIN_SECONDS: f64 = 6.0;
pub const MAX_SECONDS: f64 = 180.0;
/// The most scenes a film can have, also after cutting. A new film is planned with fewer.
pub const MAX_SCENES: usize = 60;
pub const MAX_PLANNED: usize = 30;
pub fn aspect(a: &str) -> (f64, f64) { match a { "4:5" => (1080.0, 1350.0), "1:1" => (1080.0, 1080.0), "16:9" => (1920.0, 1080.0), _ => (1080.0, 1920.0) } }

pub fn is_scene_id(s: &str) -> bool { s.len() == 9 && s.starts_with("scene-") && s[6..].bytes().all(|b| b.is_ascii_digit()) }
pub fn is_project_id(s: &str) -> bool { (4..=64).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-') }
pub fn scene_id() -> Shape { like(usize::MAX, r"\Ascene-\d{3}\z") }

#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Transition { #[serde(rename = "type")] pub kind: String, pub duration: f64 }
impl Transition { pub fn cut() -> Self { Self { kind: "cut".into(), duration: 0.4 } } }

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Element { pub id: String, pub name: String, #[serde(rename = "type")] pub kind: String, #[serde(skip_serializing_if = "Option::is_none")] pub props: Option<Vec<String>> }
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Mark { #[serde(skip_serializing_if = "Option::is_none")] pub name: Option<String>, #[serde(skip_serializing_if = "Option::is_none")] pub locked: Option<bool> }

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Scene {
    pub id: String, pub name: String, pub description: String, pub purpose: String, pub camera: String,
    /// Its place on the timeline, in seconds.
    pub duration: f64,
    /// The length it was animated for.
    pub authored: f64,
    pub fit: String, pub transition: Transition, pub state: String, pub problems: Vec<String>,
    /// Which drawing is shown. 0 means nothing has been drawn yet.
    pub rev: u32,
    pub elements: Vec<Element>,
    /// What can be heard in the scene, and when, in the time it was animated for. Scenes name these moments themselves.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub hits: Vec<Word>,
    /// What has to be right at which moment. Scenes name these moments too, and the review looks at exactly them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub sights: Vec<Word>,
    /// How the scene was planned: its one picture, how it takes over from the last scene, and what happens in it.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub plan: Option<Plan>,
    /// The stretch of the drawing that is shown, in the time it was animated for. Nothing means all of it.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub show: Option<Span>,
    /// The words the drawing went by when it was cut, in its own time. A cut must not change the picture.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub heard: Vec<Word>,
    /// What was taken off its front, so it can be given back.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub front: Option<Front>,
    /// The scene this one was cut from. Sounds made for a moment of that scene are found here too.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub of: Option<String>,
    pub overrides: IndexMap<String, Map<String, Value>>,
    pub marks: IndexMap<String, Mark>,
}
/// How many seconds are gone from the front of a scene, and the sounds and captions as they were, counted from the old front.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Front { pub by: f64, pub audio: Vec<Audio>, pub captions: Vec<Caption> }
/// The plan of a scene, as Claude wrote it.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Plan { pub picture: String, pub starts: String, pub ends: String, pub beats: Vec<Word>,
    /// What the voice will say, as long as nothing is recorded.
    #[serde(default, skip_serializing_if = "String::is_empty")] pub words: String }
impl Plan { pub fn is_empty(&self) -> bool { self.picture.is_empty() && self.starts.is_empty() && self.ends.is_empty() && self.beats.is_empty() && self.words.is_empty() } }
/// A drawing that scenes share: a person, a thing or a room, kept once for the film.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Part { pub id: String, pub file: String }
impl Scene {
    /// The scene with all of its drawing, as if it had never been cut.
    pub fn whole(&self) -> Scene { if self.show.is_none() { self.clone() } else { Scene { show: None, duration: self.authored, ..self.clone() } } }
    pub fn planned(id: String, name: String, description: String, duration: f64) -> Self {
        Scene { id, name, description, purpose: String::new(), camera: String::new(), duration, authored: duration, fit: "stretch".into(), transition: Transition::cut(), state: "planned".into(), problems: vec![], rev: 0, elements: vec![], hits: vec![], sights: vec![], plan: None, show: None, heard: vec![], front: None, of: None, overrides: IndexMap::new(), marks: IndexMap::new() }
    }
}
/// A stretch of a recording in which someone speaks, in seconds of the file.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Span { pub from: f64, pub to: f64 }
/// A spoken word and the moment it begins, in seconds of the file.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Word { pub text: String, pub at: f64 }
fn none(v: &f64) -> bool { *v == 0.0 }
fn off(v: &bool) -> bool { !*v }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Audio {
    pub id: String, pub kind: String, pub name: String, pub file: String, pub scene_id: Option<String>, pub start: f64, pub offset: f64, pub duration: f64, pub source: f64,
    pub volume: f64, pub fade_in: f64, pub fade_out: f64, pub muted: bool, pub raw: Option<String>, pub speed: f64, pub level: bool, pub clean: bool,
    /// How much softer music gets while someone speaks. 0 leaves it alone, 1 silences it.
    #[serde(default, skip_serializing_if = "none")] pub dip: f64,
    /// Only for a voice: where it speaks, and when each word begins.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub speech: Vec<Span>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub said: Vec<Word>,
    /// How loud the voice is, 25 times a second of the file, one letter for each: 0 is silent, z is loudest. Mouths follow it.
    #[serde(default, skip_serializing_if = "String::is_empty")] pub loud: String,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Caption {
    pub id: String, pub text: String, pub scene_id: Option<String>, pub start: f64, pub duration: f64,
    /// When each word is said, counted from the start of the caption. Empty when nobody has listened to a voice for it.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub at: Vec<f64>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Layer {
    pub id: String, pub kind: String, pub name: String, pub text: String, pub file: Option<String>, pub start: f64, pub duration: f64, pub x: f64, pub y: f64, pub width: f64, pub font_size: f64, pub font: String,
    pub color: String, pub rotation: f64, pub opacity: f64, pub enter: String, pub weight: f64, pub align: String, pub stroke: Option<String>, pub stroke_width: f64, pub background: Option<String>, pub hidden: bool, pub locked: bool,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CaptionStyle { pub look: String, pub size: f64, pub y: f64, pub color: String, pub accent: String, pub font: Option<String>, pub weight: Option<f64>, pub align: String,
    /// Capitals or not. Nothing means the way of the look.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub caps: Option<bool>,
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Brief {
    pub story: String, pub title: String, pub message: String, pub seconds: f64, pub style: String, pub format: Option<String>, pub aspect: String, pub narration: bool, pub captions: String,
    pub language: String, pub music: String, pub sfx: bool, pub pacing: String, pub colors: String,
    /// Have reference pictures made before the scenes are drawn.
    #[serde(default, skip_serializing_if = "off")] pub pictures: bool,
    /// Show the plan and wait before anything is drawn. Only for an idea: a finished script needs no planning.
    #[serde(default, skip_serializing_if = "off")] pub approve: bool,
    /// The script was checked and locked by the person. This is what was found and chosen then.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub locked: Option<Locked>,
}
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Locked {
    /// What people type to find this story, the most likely one first.
    pub searches: Vec<String>, pub title: String,
    /// What the first frame shows, when a new opening was chosen.
    pub picture: String,
    /// How the end leads back into the beginning. Empty when it does not.
    #[serde(rename = "loop")] pub again: String,
    /// What was found out about the claims in the script.
    pub facts: Vec<String>,
}
/// A picture that Claude looks at while it draws. It is never part of the film.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Reference {
    pub id: String, pub kind: String, pub name: String, pub prompt: String, pub scenes: Vec<String>, #[serde(default)] pub file: String,
    /// The same subject as shapes that can be edited.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub drawing: Option<String>,
}
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct References { pub pictures: Vec<Reference> }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Change { pub scene_id: String, pub from: f64, pub to: f64 }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Note { pub id: String, pub at: f64, pub from: String, pub text: String, pub scene_id: Option<String>, pub status: String, pub changes: Vec<Change>,
    /// The request that this line answers.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub to: Option<String> }
/// Where in the picture, as shares of its width and height. Without a size it is a point.
#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
pub struct Spot { pub x: f64, pub y: f64, pub w: f64, pub h: f64 }
/// Spoken words, counted from the first one of their scene, and how they read.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Quoted { pub from: u32, pub to: u32, pub text: String,
    /// They stand in the description, and nobody says them.
    #[serde(default, skip_serializing_if = "off")] pub act: bool }
/// Something the person wants changed: a mark on the script, a piece of tape on a strip, a pin on the picture.
/// It is kept with the film until it is sent, and undo leaves it alone.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Wish {
    pub id: String, pub at: f64,
    /// Nothing means the whole film.
    pub scene_id: Option<String>,
    /// The moment it is about, in seconds from the start of its scene.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub t: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub element: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub spot: Option<Spot>,
    /// The line a pencil drew around it: x and y by turns.
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub ink: Vec<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub words: Option<Quoted>,
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub files: Vec<String>,
    pub state: String,
    /// What Claude said about it, or why it did not work.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub reply: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub changes: Vec<Change>,
    /// The note it was sent as, in the conversation with Claude.
    #[serde(default, skip_serializing_if = "Option::is_none")] pub note: Option<String>,
}
impl Wish {
    /// As it is before it is sent.
    pub fn written(self) -> Wish { Wish { state: "written".into(), reply: None, changes: vec![], note: None, ..self } }
}
/// A scene that was set aside. It is kept with its sounds and captions, and not played.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Aside { pub scene: Scene, pub home: u32, pub audio: Vec<Audio>, pub captions: Vec<Caption> }
/// A chapter begins with this scene and goes on until the next one begins.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Chapter { pub name: String, pub scene: String }
/// Something Claude has to know before it can go on.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Question { pub text: String, pub options: Vec<String> }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ask { pub text: String, pub options: Vec<String>, pub note_id: String, pub scene_id: Option<String>, pub element: Option<String> }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Gen { pub stage: String, pub session: Option<String>, pub error: Option<String>, pub ask: Option<Ask> }
pub type Direction = Map<String, Value>;
/// One of the twelve small frames of a scene.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Cover { pub scene_id: String, pub frame: u32 }
/// The words and the cover a film is posted with.
#[derive(Clone, Debug, Default, PartialEq, Serialize, Deserialize)]
pub struct Publish { pub title: String, pub description: String, pub tags: Vec<String>, pub question: String, #[serde(default, skip_serializing_if = "Option::is_none")] pub cover: Option<Cover> }
/// Someone may choose a cover before there are any words.
impl Publish { pub fn has_words(&self) -> bool { !(self.title.is_empty() && self.description.is_empty()) } }

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub schema: u32, pub id: String, pub name: String, pub brief: Brief, pub direction: Option<Direction>, pub width: f64, pub height: f64, pub fps: f64, pub scenes: Vec<Scene>, pub audio: Vec<Audio>, pub captions: Vec<Caption>,
    pub caption_style: CaptionStyle, pub layers: Vec<Layer>, pub muted_tracks: Vec<String>, pub hidden_tracks: Vec<String>, pub normalize: bool, pub notes: Vec<Note>, #[serde(rename = "gen")] pub work: Gen,
    #[serde(default, skip_serializing_if = "Option::is_none")] pub publish: Option<Publish>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub pictures: Vec<Reference>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub parts: Vec<Part>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub wishes: Vec<Wish>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub bin: Vec<Aside>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")] pub chapters: Vec<Chapter>,
    pub created_at: f64, pub updated_at: f64, pub version: f64,
}
impl Project {
    pub fn read(v: &Value) -> Res<Project> { shaped(&PROJECT, v) }
    /// The same film after going through every check again.
    pub fn checked(&self) -> Res<Project> { Project::read(&serde_json::to_value(self)?) }
    pub fn scene(&self, id: &str) -> Option<&Scene> { self.scenes.iter().find(|s| s.id == id) }
    pub fn drawn(&self) -> bool { self.scenes.iter().all(|s| s.rev > 0) }
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BoardMusic { pub track: String, pub volume: f64 }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BoardSound { pub sound: String, pub at: f64, pub volume: f64, #[serde(skip_serializing_if = "Option::is_none")] pub duration: Option<f64> }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BoardCaption { pub text: String, pub at: f64, pub duration: f64 }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct BoardScene { pub id: String, pub name: String, pub description: String, pub purpose: String, pub duration: f64, pub camera: String, pub sound: Vec<BoardSound>, pub captions: Vec<BoardCaption>, pub narration: String, pub transition: Transition,
    #[serde(default, skip_serializing_if = "String::is_empty")] pub picture: String, #[serde(default, skip_serializing_if = "String::is_empty")] pub starts: String, #[serde(default, skip_serializing_if = "String::is_empty")] pub ends: String, #[serde(default, skip_serializing_if = "Vec::is_empty")] pub beats: Vec<Word> }
impl BoardScene {
    pub fn plan(&self) -> Option<Plan> { Some(Plan { picture: self.picture.clone(), starts: self.starts.clone(), ends: self.ends.clone(), beats: self.beats.clone(), words: self.narration.trim().to_string() }).filter(|p| !p.is_empty()) }
}
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Board { #[serde(skip_serializing_if = "Option::is_none")] pub title: Option<String>, #[serde(default)] pub music: Option<BoardMusic>, pub scenes: Vec<BoardScene> }
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct SceneFile { pub id: String, pub duration: f64, pub elements: Vec<Element> }

pub fn shaped<T: DeserializeOwned>(s: &Shape, v: &Value) -> Res<T> {
    match s.check(Some(v)) { Ok(v) => Ok(serde_json::from_value(v)?), Err(e) => Err(e.into()) }
}

// ---- shapes -------------------------------------------------------------------------
pub fn override_fields() -> Fields { crate::shape::part(own_fields()) }
/// Everything a person can change about a part of a scene.
pub fn own_fields() -> Fields {
    vec![
        ("x", Num(-4000.0, 4000.0)), ("y", Num(-4000.0, 4000.0)), ("scale", Num(0.05, 10.0)), ("rotation", Num(-720.0, 720.0)), ("opacity", Num(0.0, 1.0)), ("hidden", Bool), ("color", Colour), ("stroke", Colour), ("text", text(400)), ("font", text(60)),
        ("fontSize", Num(6.0, 900.0)), ("weight", Num(100.0, 900.0)), ("brightness", Num(0.0, 3.0)), ("contrast", Num(0.0, 3.0)), ("saturation", Num(0.0, 3.0)), ("tint", Colour), ("tintAmount", Num(0.0, 1.0)),
        ("enter", one(ENTRANCES)), ("enterAt", Num(0.0, 600.0)), ("enterDur", Num(0.05, 10.0)), ("enterEase", one(&["smooth", "soft", "even", "spring"])), ("enterFrom", Num(-3000.0, 3000.0)),
    ]
}
fn element() -> Shape { obj(vec![("id", like(usize::MAX, r"\A[a-z0-9][a-z0-9-]{0,40}\z")), ("name", Text(1, 60)), ("type", one(&["text", "figure", "shape", "group", "background"])), ("props", maybe(list(one(PROPS), 0, usize::MAX)))]) }
pub fn transition() -> Shape { obj(vec![("type", one(TRANSITIONS)), ("duration", Num(0.1, 2.0))]) }
fn scene() -> Shape {
    obj(vec![
        ("id", scene_id()), ("name", text(80)), ("description", text(1200)), ("purpose", otherwise(text(400), json!(""))), ("camera", otherwise(text(400), json!(""))), ("duration", Num(0.5, 120.0)), ("authored", Num(0.5, 120.0)),
        ("fit", otherwise(one(&["stretch", "hold"]), json!("stretch"))), ("transition", otherwise(transition(), json!({"type": "cut", "duration": 0.4}))), ("state", otherwise(one(&["planned", "generating", "ready", "review", "failed"]), json!("planned"))),
        ("problems", otherwise(list(text(usize::MAX), 0, usize::MAX), json!([]))), ("rev", otherwise(Int(0.0, 9e15), json!(0))), ("elements", otherwise(list(element(), 0, usize::MAX), json!([]))), ("hits", maybe(list(obj(vec![("text", text(80)), ("at", Num(0.0, 600.0))]), 0, 80))), ("sights", maybe(list(obj(vec![("text", text(120)), ("at", Num(0.0, 600.0))]), 0, 12))),
        ("plan", maybe(obj(vec![("picture", otherwise(text(400), json!(""))), ("starts", otherwise(text(400), json!(""))), ("ends", otherwise(text(400), json!(""))), ("beats", otherwise(list(obj(vec![("text", text(240)), ("at", Num(0.0, 600.0))]), 0, 12), json!([]))), ("words", maybe(text(1200)))]))),
        ("show", maybe(obj(vec![("from", Num(0.0, 120.0)), ("to", Num(0.0, 120.0))]))), ("heard", maybe(list(obj(vec![("text", text(80)), ("at", Num(0.0, 600.0))]), 0, 2000))),
        ("front", maybe(obj(vec![("by", Num(0.0, 600.0)), ("audio", clip_list()), ("captions", caption_list())]))), ("of", maybe(scene_id())),
        ("overrides", otherwise(named(obj(override_fields())), json!({}))), ("marks", otherwise(named(obj(vec![("name", maybe(Text(1, 60))), ("locked", maybe(Bool))])), json!({}))),
    ])
}
pub fn audio_fields() -> Fields {
    vec![
        ("id", text(40)), ("kind", one(AUDIO_KINDS)), ("name", text(80)), ("file", Path), ("sceneId", otherwise(or_null(scene_id()), Value::Null)), ("start", Num(0.0, 3600.0)), ("offset", otherwise(Num(0.0, 36000.0), json!(0))), ("duration", Num(0.05, 3600.0)), ("source", Num(0.0, 36000.0)),
        ("volume", otherwise(Num(0.0, 2.0), json!(1))), ("fadeIn", otherwise(Num(0.0, 30.0), json!(0))), ("fadeOut", otherwise(Num(0.0, 30.0), json!(0))), ("muted", otherwise(Bool, json!(false))), ("raw", otherwise(or_null(Path), Value::Null)), ("speed", otherwise(Num(0.5, 2.0), json!(1))), ("level", otherwise(Bool, json!(false))), ("clean", otherwise(Bool, json!(false))),
        ("dip", maybe(Num(0.0, 1.0))), ("speech", maybe(list(obj(vec![("from", Num(0.0, 36000.0)), ("to", Num(0.0, 36000.0))]), 0, 2000))), ("said", maybe(list(obj(vec![("text", text(80)), ("at", Num(0.0, 36000.0))]), 0, 6000))), ("loud", maybe(text(200_000))),
    ]
}
pub fn caption_fields() -> Fields { vec![("id", text(40)), ("text", text(240)), ("sceneId", otherwise(or_null(scene_id()), Value::Null)), ("start", Num(0.0, 3600.0)), ("duration", Num(0.1, 60.0)), ("at", maybe(list(Num(0.0, 60.0), 0, 240)))] }
pub fn layer_fields() -> Fields {
    vec![
        ("id", text(40)), ("kind", one(&["text", "image"])), ("name", text(80)), ("text", otherwise(text(400), json!(""))), ("file", otherwise(or_null(Path), Value::Null)), ("start", Num(0.0, 3600.0)), ("duration", Num(0.1, 3600.0)), ("x", Num(-4000.0, 4000.0)), ("y", Num(-4000.0, 4000.0)),
        ("width", otherwise(Num(10.0, 4000.0), json!(800))), ("fontSize", otherwise(Num(6.0, 600.0), json!(96))), ("font", otherwise(text(60), json!("Reel Wide"))), ("color", otherwise(Colour, json!("#ffffff"))), ("rotation", otherwise(Num(-720.0, 720.0), json!(0))), ("opacity", otherwise(Num(0.0, 1.0), json!(1))),
        ("enter", otherwise(one(&["none", "fade", "rise", "pop", "wipe"]), json!("fade"))), ("weight", otherwise(Num(100.0, 900.0), json!(700))), ("align", otherwise(one(&["left", "center", "right"]), json!("center"))), ("stroke", otherwise(or_null(Colour), Value::Null)), ("strokeWidth", otherwise(Num(0.0, 60.0), json!(8))),
        ("background", otherwise(or_null(Colour), Value::Null)), ("hidden", otherwise(Bool, json!(false))), ("locked", otherwise(Bool, json!(false))),
    ]
}
pub fn caption_style_fields() -> Fields {
    vec![
        ("look", otherwise(one(CAPTION_LOOKS), json!("plain"))), ("size", otherwise(Num(24.0, 140.0), json!(58))), ("y", otherwise(Num(0.1, 0.95), json!(0.68))), ("color", otherwise(Colour, json!("#ffffff"))), ("accent", otherwise(Colour, json!("#ffd84a"))),
        ("font", otherwise(or_null(text(60)), Value::Null)), ("weight", otherwise(or_null(Num(100.0, 900.0)), Value::Null)), ("align", otherwise(one(&["left", "center", "right"]), json!("center"))), ("caps", maybe(Bool)),
    ]
}
/// A brief. With a list of looks, only those are accepted.
pub fn brief(looks: Option<Vec<String>>) -> Shape {
    obj(vec![
        ("story", Say(12, 8000, "Describe what happens in a sentence or two")), ("title", otherwise(text(100), json!(""))), ("message", otherwise(text(400), json!(""))), ("seconds", otherwise(Num(MIN_SECONDS, MAX_SECONDS), json!(30))), ("style", looks.map_or(text(40), One)),
        ("format", otherwise(or_null(one(&["emotional", "motivational", "educational", "comedy", "horror", "mystery", "historical", "fiction", "life lesson"])), Value::Null)), ("aspect", otherwise(aspects(), json!("9:16"))), ("narration", otherwise(Bool, json!(false))), ("captions", otherwise(captions(), json!("auto"))),
        ("language", otherwise(text(60), json!("English"))), ("music", otherwise(text(120), json!("auto"))), ("sfx", otherwise(Bool, json!(true))), ("pacing", otherwise(pacing(), json!("balanced"))), ("colors", otherwise(text(200), json!(""))), ("pictures", maybe(Bool)), ("approve", maybe(Bool)),
        ("locked", maybe(obj(vec![("searches", list(text(80), 0, 5)), ("title", text(100)), ("picture", text(400)), ("loop", text(400)), ("facts", list(text(800), 0, 20))]))),
    ])
}
pub fn aspects() -> Shape { one(&["9:16", "4:5", "1:1", "16:9"]) }
pub fn captions() -> Shape { one(&["auto", "off", "plain", "strip", "words", "spoken", "paper"]) }
pub fn pacing() -> Shape { one(&["calm", "balanced", "quick"]) }
fn note() -> Shape {
    obj(vec![
        ("id", text(usize::MAX)), ("at", Num(f64::MIN, f64::MAX)), ("from", one(&["you", "studio"])), ("text", text(4000)), ("sceneId", otherwise(or_null(text(usize::MAX)), Value::Null)), ("status", otherwise(one(&["queued", "working", "done", "failed", "cancelled"]), json!("done"))),
        ("changes", otherwise(list(obj(vec![("sceneId", text(usize::MAX)), ("from", Num(f64::MIN, f64::MAX)), ("to", Num(f64::MIN, f64::MAX))]), 0, usize::MAX), json!([]))), ("to", maybe(text(usize::MAX))),
    ])
}
pub fn wish() -> Shape {
    let word = || Int(0.0, 6000.0);
    obj(vec![
        ("id", Text(1, 40)), ("at", Num(f64::MIN, f64::MAX)), ("sceneId", otherwise(or_null(scene_id()), Value::Null)), ("t", maybe(Num(0.0, 3600.0))), ("element", maybe(text(60))),
        ("spot", maybe(obj(vec![("x", Num(0.0, 1.0)), ("y", Num(0.0, 1.0)), ("w", otherwise(Num(0.0, 1.0), json!(0))), ("h", otherwise(Num(0.0, 1.0), json!(0)))]))), ("ink", maybe(list(Num(-1.0, 2.0), 0, 240))),
        ("words", maybe(obj(vec![("from", word()), ("to", word()), ("text", text(400)), ("act", maybe(Bool))]))), ("text", otherwise(text(1000), json!(""))), ("files", maybe(list(Path, 0, 6))),
        ("state", otherwise(one(&["written", "waiting", "working", "done", "failed"]), json!("written"))), ("reply", maybe(text(600))),
        ("changes", maybe(list(obj(vec![("sceneId", text(usize::MAX)), ("from", Num(f64::MIN, f64::MAX)), ("to", Num(f64::MIN, f64::MAX))]), 0, usize::MAX))), ("note", maybe(text(40))),
    ])
}
fn aside() -> Shape { obj(vec![("scene", scene()), ("home", Int(0.0, 100.0)), ("audio", clip_list()), ("captions", caption_list())]) }
fn clip_list() -> Shape { otherwise(list(obj(audio_fields()), 0, 300), json!([])) }
fn caption_list() -> Shape { otherwise(list(obj(caption_fields()), 0, 400), json!([])) }
fn question_fields() -> Fields { vec![("text", Words(3, 400)), ("options", otherwise(list(Words(0, 90), 0, 4), json!([])))] }

pub fn publish() -> Shape {
    obj(vec![
        ("title", otherwise(text(100), json!(""))), ("description", otherwise(text(2000), json!(""))), ("tags", otherwise(list(like(40, r"\A[^\s#,]+\z"), 0, 5), json!([]))), ("question", otherwise(text(200), json!(""))),
        ("cover", maybe(or_null(obj(vec![("sceneId", scene_id()), ("frame", Int(0.0, 11.0))])))),
    ])
}
pub const PICTURE_KINDS: &[&str] = &["person", "place", "thing", "moment"];
/// More pictures than this cost more time than they save.
pub const MAX_PICTURES: usize = 6;
/// More shared drawings than this and nobody shares them.
pub const MAX_PARTS: usize = 24;
pub fn part_id() -> Shape { like(usize::MAX, r"\A[a-z0-9][a-z0-9-]{0,30}\z") }
fn reference_fields() -> Fields { vec![("id", like(usize::MAX, r"\A[a-z0-9][a-z0-9-]{0,30}\z")), ("kind", one(PICTURE_KINDS)), ("name", Words(1, 60)), ("prompt", Words(20, 2000)), ("scenes", otherwise(list(scene_id(), 0, 30), json!([])))] }
fn reference() -> Shape { let mut f = reference_fields(); f.extend(vec![("file", Path), ("drawing", maybe(Path))]); obj(f) }
/// The pictures Claude asks for, next to the storyboard.
pub static REFERENCES: LazyLock<Shape> = LazyLock::new(|| obj(vec![("pictures", list(obj(reference_fields()), 0, MAX_PICTURES))]));
pub static DIRECTION: LazyLock<Shape> = LazyLock::new(direction);
fn direction() -> Shape {
    Obj(vec![
        ("title", Words(0, 100)), ("logline", Words(0, 400)), ("format", Loose(40)), ("tone", otherwise(Words(0, 400), json!(""))), ("palette", otherwise(named(text(40)), json!({}))), ("environment", otherwise(Words(0, 1600), json!(""))),
        ("motion", otherwise(Words(0, 1600), json!(""))), ("sound", otherwise(Words(0, 1200), json!(""))), ("cast", otherwise(named(named(Any)), json!({}))),
    ], Extra::Keep)
}
pub static QUESTION: LazyLock<Shape> = LazyLock::new(|| obj(question_fields()));
pub static PROJECT: LazyLock<Shape> = LazyLock::new(|| {
    let ask = || { let mut f = question_fields(); f.extend(vec![("noteId", text(usize::MAX)), ("sceneId", or_null(text(usize::MAX))), ("element", or_null(text(usize::MAX)))]); obj(f) };
    obj(vec![
        ("schema", Is(json!(1))), ("id", like(usize::MAX, PROJECT_ID)), ("name", Text(1, 100)), ("brief", brief(None)), ("direction", otherwise(or_null(direction()), Value::Null)), ("width", Int(240.0, 3840.0)), ("height", Int(240.0, 3840.0)), ("fps", otherwise(Of(FPS), json!(30))),
        ("scenes", list(scene(), 0, MAX_SCENES)), ("audio", clip_list()), ("captions", caption_list()),
        ("captionStyle", otherwise(obj(caption_style_fields()), json!({"look": "plain", "size": 58, "y": 0.68, "color": "#ffffff", "accent": "#ffd84a", "font": null, "weight": null, "align": "center"}))), ("layers", otherwise(list(obj(layer_fields()), 0, 100), json!([]))),
        ("mutedTracks", otherwise(list(one(AUDIO_KINDS), 0, usize::MAX), json!([]))), ("hiddenTracks", otherwise(list(one(HIDEABLE), 0, usize::MAX), json!([]))), ("normalize", otherwise(Bool, json!(true))), ("notes", otherwise(list(note(), 0, usize::MAX), json!([]))),
        ("gen", otherwise(obj(vec![("stage", one(&["idle", "story", "plan", "scenes", "review", "edit", "done", "failed", "cancelled"])), ("session", or_null(text(usize::MAX))), ("error", or_null(text(usize::MAX))), ("ask", otherwise(or_null(ask()), Value::Null))]), json!({"stage": "idle", "session": null, "error": null, "ask": null}))),
        ("publish", maybe(or_null(publish()))), ("pictures", maybe(list(reference(), 0, 12))), ("parts", maybe(list(obj(vec![("id", part_id()), ("file", Path)]), 0, MAX_PARTS))),
        ("wishes", maybe(list(wish(), 0, 300))), ("bin", maybe(list(aside(), 0, 60))), ("chapters", maybe(list(obj(vec![("name", text(80)), ("scene", scene_id())]), 0, 60))), ("createdAt", Num(f64::MIN, f64::MAX)), ("updatedAt", Num(f64::MIN, f64::MAX)), ("version", otherwise(Int(-9e15, 9e15), json!(1))),
    ])
});
/// What Claude writes for the storyboard step.
pub static BOARD: LazyLock<Shape> = LazyLock::new(|| {
    obj(vec![
        ("title", maybe(Words(0, 100))), ("music", maybe(or_null(obj(vec![("track", text(60)), ("volume", otherwise(Near(0.0, 1.0), json!(0.5)))])))),
        ("scenes", list(obj(vec![
            ("id", scene_id()), ("name", Words(1, 80)), ("description", Words(1, 1200)), ("purpose", otherwise(Words(0, 400), json!(""))), ("duration", Num(0.5, 60.0)), ("camera", otherwise(Words(0, 400), json!(""))),
            ("sound", otherwise(list(obj(vec![("sound", text(60)), ("at", Near(0.0, 60.0)), ("volume", otherwise(Near(0.0, 1.5), json!(0.8))), ("duration", maybe(Near(0.05, 60.0)))]), 0, usize::MAX), json!([]))),
            ("captions", otherwise(list(obj(vec![("text", Words(1, 240)), ("at", Near(0.0, 60.0)), ("duration", Near(0.2, 30.0))]), 0, usize::MAX), json!([]))), ("narration", otherwise(Words(0, 1200), json!(""))),
            ("transition", otherwise(obj(vec![("type", one(TRANSITIONS)), ("duration", otherwise(Near(0.1, 2.0), json!(0.4)))]), json!({"type": "cut", "duration": 0.4}))),
            ("picture", maybe(Words(0, 400))), ("starts", maybe(Words(0, 400))), ("ends", maybe(Words(0, 400))), ("beats", maybe(list(obj(vec![("text", Words(1, 240)), ("at", Near(0.0, 60.0))]), 0, 12))),
        ]), 1, MAX_SCENES)),
    ])
});
/// What Claude writes next to every scene.
pub static SCENE_FILE: LazyLock<Shape> = LazyLock::new(|| obj(vec![("id", scene_id()), ("duration", Num(0.5, 120.0)), ("elements", otherwise(list(element(), 0, 40), json!([])))]));
