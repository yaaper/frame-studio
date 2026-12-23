//! Real pages in the real page engine: checks, stills and whole exports. Needs a display; the test script gives it a hidden one.
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use studio::{checks, exporter, files, ops, run, settings, store};

static ONE: Mutex<()> = Mutex::new(());
fn home() -> PathBuf {
    static H: std::sync::OnceLock<PathBuf> = std::sync::OnceLock::new();
    H.get_or_init(|| {
        let h = std::env::temp_dir().join(format!("reel-draw-{}", files::uid(3)));
        // SAFETY: set before anything reads them; every test starts here under one lock.
        unsafe { std::env::set_var("REEL_HOME", h.join("videos")); std::env::set_var("REEL_USER_DATA", h.join("data")); std::env::set_var("REEL_PROGRAM", env!("CARGO_BIN_EXE_reel-maker")); }
        std::fs::create_dir_all(h.join("videos/Projects")).unwrap();
        h
    }).clone()
}
fn bring(film: &str) -> String { store::import(&Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples").join(film)).unwrap() }
fn options(dir: &Path, name: &str) -> exporter::Options { exporter::Options { height: 720.0, fps: 24.0, quality: "draft".into(), shape: "film".into(), sound: true, dir: files::text(dir), name: name.into() } }

#[test]
fn checks_a_scene_and_keeps_its_stills() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let html = store::rev_source(&id, "scene-001", p.scenes[0].rev).unwrap();
    let out = h.join("stills");
    let seen = checks::inspect(&p, &p.scenes[0], &html, &out);
    assert_eq!(seen.errors, Vec::<String>::new());
    assert_eq!(files::names(&out).len(), 12);
    let broken = checks::inspect(&p, &p.scenes[0], &html.replace("RM.scene(", "nothing.here();RM.scene("), &h.join("bad"));
    assert!(!broken.errors.is_empty(), "a scene that throws has to be reported");
    let empty = r#"<div class="frame"></div><script>RM.scene("scene-001",(s)=>{})</script>"#;
    assert_eq!(checks::inspect(&p, &p.scenes[0], empty, &h.join("empty")).errors, ["Every frame is blank"]);
}
#[test]
fn exports_the_right_frames_with_sound() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    for s in ["scene-003", "scene-004"] { store::edit(&id, ops::Op::read(&serde_json::json!({"type": "scene.delete", "id": s})).unwrap(), false, None).unwrap(); }
    let p = store::project(&id).unwrap();
    let frames = (studio::timing::total(&p) * 24.0).round() as u32;
    let o = options(&h.join("out"), "a: test?");
    exporter::export(exporter::begin(&id, &o).unwrap(), o);
    let s = exporter::last().unwrap();
    assert_eq!((s.stage.as_str(), s.error.clone(), s.frame), ("done", None, frames));
    let file = s.file.unwrap();
    assert!(file.ends_with("a test.mp4"), "{file}");
    let j: Value = serde_json::from_slice(&run::run(run::ffprobe(), &["-v", "error", "-show_entries", "stream=codec_name,width,height,pix_fmt", "-of", "json", &file]).out).unwrap();
    assert_eq!((j["streams"][0]["width"].as_u64(), j["streams"][0]["height"].as_u64(), j["streams"][1]["codec_name"].as_str()), (Some(720), Some(1280), Some("aac")));
    assert!(!store::at(&id, "film-export.html").exists());
    println!("{} frames in {:.1} s, settings in {}", s.frame, s.elapsed, settings::user_dir("").display());
}
