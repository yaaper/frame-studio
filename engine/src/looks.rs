//! The looks a film can have. The list itself is shared with the window: src/shared/looks.json.
use crate::js;
use crate::model::CaptionStyle;
use indexmap::IndexMap;
use serde::Deserialize;
use std::sync::LazyLock;

#[derive(Deserialize)]
pub struct Font { pub family: String, pub weight: String }
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Look {
    pub id: String, pub name: String, pub fonts: Vec<Font>, pub caption_font: String, pub caption_color: String, pub caption_y: f64,
    pub caption_look: String, pub caption_accent: String, pub caption_size: f64, pub caption_caps: bool, pub narrated: bool,
    /// Built from sets with real light, so Claude reads the guide to them.
    #[serde(default)] pub light: bool,
    /// Kept for films that were made in it. New films cannot choose it.
    #[serde(default)] pub retired: bool,
    /// What the captions of new films look like, where that changed. Films made before keep theirs.
    #[serde(default)] pub caption_fresh: Option<Fresh>,
}
#[derive(Deserialize)]
pub struct Fresh { pub font: String, pub caps: bool }
#[derive(Deserialize)]
pub struct FontFile { pub file: String, pub weight: String, pub stretch: Option<String> }
#[derive(Deserialize)]
struct Book { fonts: IndexMap<String, FontFile>, looks: Vec<Look> }
static BOOK: LazyLock<Book> = LazyLock::new(|| serde_json::from_str(include_str!("../../src/shared/looks.json")).expect("the list of looks"));

pub fn looks() -> &'static [Look] { &BOOK.looks }
/// The looks a new film can have.
pub fn on_offer() -> Vec<String> { looks().iter().filter(|l| !l.retired).map(|l| l.id.clone()).collect() }
pub fn fonts() -> &'static IndexMap<String, FontFile> { &BOOK.fonts }
pub fn look(id: &str) -> &'static Look { looks().iter().find(|s| s.id == id).unwrap_or(&BOOK.looks[0]) }
/// Captions the way this look draws them.
pub fn caption_style(id: &str, width: f64) -> CaptionStyle {
    let s = look(id);
    CaptionStyle { look: s.caption_look.clone(), size: js::round(s.caption_size * (width / 1080.0).min(1.0)), y: s.caption_y, color: s.caption_color.clone(), accent: s.caption_accent.clone(), font: s.caption_fresh.as_ref().map(|f| f.font.clone()), weight: None, align: "center".into(), caps: s.caption_fresh.as_ref().map(|f| f.caps) }
}
