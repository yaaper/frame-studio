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
/// Two scenes of a finished example, for quick exports.
fn short_film() -> String {
    let id = bring("the-3-am-cringe-replay");
    for s in ["scene-003", "scene-004"] { store::edit(&id, ops::Op::read(&serde_json::json!({"type": "scene.delete", "id": s})).unwrap(), false, None).unwrap(); }
    id
}
fn options(dir: &Path, name: &str) -> exporter::Options { exporter::Options { height: 720.0, fps: 24.0, quality: "draft".into(), shape: "film".into(), sound: true, kit: true, dir: files::text(dir), name: name.into() } }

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
/// A person in parts, as a picture program would hand one over.
const PERSON: &str = r##"<svg viewBox="0 0 400 800"><g id="leg-left" fill="#223"><path d="M150 440h50v280h-50Z"/></g><g id="leg-right" fill="#223"><path d="M210 440h50v280h-50Z"/></g><g id="shoe-left"><path d="M140 715h70v30h-70Z"/></g><g id="shoe-right"><path d="M205 715h70v30h-70Z"/></g><g id="arm-left" fill="#a33" stroke="#111"><path d="M120 210h40v260h-40Z"/></g><g id="arm-right" fill="#a33" stroke="#111"><path d="M250 210h40v260h-40Z"/></g><g id="body" fill="#a33"><path d="M140 200h130v270h-130Z"/></g><g id="head"><circle cx="205" cy="120" r="70" fill="#fc9"/><g id="eyes"><circle cx="215" cy="110" r="6"/><circle cx="245" cy="110" r="6"/></g><g id="mouth"><path d="M215 150h30" stroke="#111" fill="none"/></g></g></svg>"##;
#[test]
fn shared_drawings_act_and_are_drawn_again_when_they_change() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    studio::stage::lay_out(&id).unwrap();
    std::fs::write(studio::stage::path(&id, "parts/ada.svg"), PERSON).unwrap();
    std::fs::write(studio::stage::path(&id, "parts/bad.svg"), "<svg viewBox='0 0 1 1'><script>x()</script></svg>").unwrap();
    assert_eq!(studio::stage::take_parts(&id).unwrap().len(), 1, "a drawing with code in it is refused");
    let p = store::project(&id).unwrap();
    assert_eq!(p.parts.iter().map(|x| x.id.as_str()).collect::<Vec<_>>(), ["ada"]);
    let scene = r##"<style>.frame{background:#eee}</style><div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><g class="p"></g></svg></div><script>RM.scene("scene-001",(s)=>{
        const a = s.figure('.p', 'ada', { look: 'drawn', x: 400, y: 1500, height: 900 }); a.reach('L', 640, 900, { at: 0.2 }); a.walk({ to: 500, at: 1, dur: 1 }); a.talk({ at: 0, dur: 2 })
        const t = s.place('.p', 'ada', { name: 'two', x: 800, y: 1500, height: 500 }); t.turn('head', 20, { at: 0.5 }); s.check('her hand is on the point', 0.9)
        const u = s.place('.p', 'ada', { name: 'three', on: { 'shoe-left': [300, 1200], head: [500, 900] }, only: ['head'] })
        const [p, q] = [u.at('shoe-left'), u.at('head')]; if (Math.hypot(p[0] - 300, p[1] - 1200) + Math.hypot(q[0] - 500, q[1] - 900) > 1) throw new Error('not on its points: ' + p + ' ' + q)
        s.tl.fromTo(t.node, { opacity: 0.9 }, { opacity: 1, duration: 3, repeat: -1 }, 0)
        if (t.at('head').some((v) => !Number.isFinite(v))) throw new Error('no place') })</script>"##;
    let seen = checks::inspect(&p, &p.scenes[0], scene, &h.join("parts"));
    assert_eq!(seen.errors, Vec::<String>::new());
    assert_eq!(seen.sights.iter().map(|x| x.text.as_str()).collect::<Vec<_>>(), ["her hand is on the point"]);
    assert!(h.join("parts/sight-0.jpg").exists());
    let none = checks::inspect(&p, &p.scenes[0], &scene.replace("s.place('.p', 'ada'", "s.place('.p', 'eve'"), &h.join("none"));
    assert!(none.errors[0].contains("no shared drawing"), "{:?}", none.errors);
    // A room comes in layers, and each moves with the camera by its own distance.
    std::fs::write(studio::stage::path(&id, "parts/room.svg"), r##"<svg viewBox="0 0 1080 1920"><g id="wall" data-depth="0.3"><rect x="-200" y="-200" width="1480" height="2320" fill="#ccd"/><rect x="100" y="300" width="80" height="80" fill="#000"/></g><g id="table" data-depth="1.2"><rect x="100" y="1300" width="800" height="300" fill="#a63"/></g></svg>"##).unwrap();
    studio::stage::take_parts(&id).unwrap();
    let p = store::project(&id).unwrap();
    let room = r##"<style>.frame{background:#eee}</style><div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><g class="p"></g></svg></div><script>RM.scene("scene-001",(s)=>{
        const r = s.place('.p', 'room', { x: 0, y: 0, width: 1080, from: 'corner' }); s.camera({ x: 100, zoom: 1.1 }, { at: 0, dur: 1 })
        const [a, b] = ['wall', 'table'].map((k) => r.part(k)); const from = [a, b].map((e) => e.getBoundingClientRect().x)
        s.onLate((t) => { if (t < 1.5) return; const by = [a, b].map((e, i) => from[i] - e.getBoundingClientRect().x); if (!(by[1] > by[0] + 40)) throw new Error('layers moved ' + by) }) })</script>"##;
    let seen = checks::inspect(&p, &p.scenes[0], room, &h.join("room"));
    assert_eq!((seen.errors, seen.warnings.iter().filter(|w| w.contains("layers moved")).count()), (Vec::<String>::new(), 0));
    // A scene that shows it counts as changed when the drawing changes.
    std::fs::write(studio::stage::path(&id, "scenes/scene-001/scene.html"), scene).unwrap();
    let was = studio::stage::mark_of(&id, "scene-001").unwrap().0;
    std::fs::write(studio::stage::path(&id, "parts/ada.svg"), PERSON.replace("#a33", "#3a3")).unwrap();
    assert_ne!(was, studio::stage::mark_of(&id, "scene-001").unwrap().0);
}
#[test]
fn exports_the_right_frames_with_sound() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = short_film();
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
/// Plays the ffmpeg of a device with one graphics card and no other chip. CHIP says what is wrong with that card.
#[cfg(unix)]
const STAND_IN: &str = r#"#!/bin/sh
for a; do case "$was" in -i) src=$a;; -s) size=$a;; -r) rate=$a;; -vf) vf=$a;; esac; was=$a; last=$a; done
case "$*" in *h264_vaapi*|*h264_v4l2m2m*) exit 1;; *h264_nvenc*) ;; *) exec ffmpeg "$@";; esac
if [ "$src" != - ]; then
  [ "$CHIP" = wrong ] && src="$(echo "$src" | sed 's/^testsrc2=/color=c=green:/')"
  exec ffmpeg -v error -y -f lavfi -i "$src" -vf "$vf" -c:v libx264 -preset ultrafast "$last"
fi
[ "$CHIP" = dies ] && { head -c 9000000 >/dev/null; echo "the driver went away" >&2; exit 1; }
exec 9>"$SLOTS.1"; flock -n 9 || { exec 9>"$SLOTS.2"; flock -n 9; } || { exec 9>"$SLOTS.3"; flock -n 9; } || { echo "no room for a fourth film" >&2; exit 1; }
exec ffmpeg -v error -y -f rawvideo -pix_fmt bgra -s "$size" -r "$rate" -i - -vf "$vf" -c:v libx264 -preset ultrafast "$last"
"#;
#[cfg(unix)]
fn export_with(chip: &str) -> (exporter::State, u32, Vec<String>) {
    use std::os::unix::fs::PermissionsExt;
    let h = home();
    let id = short_film();
    let bin = h.join("stand-in.sh");
    std::fs::write(&bin, STAND_IN).unwrap();
    std::fs::set_permissions(&bin, std::fs::Permissions::from_mode(0o755)).unwrap();
    let had = files::log_lines(200).len();
    let frames = (studio::timing::total(&store::project(&id).unwrap()) * 30.0).round() as u32;
    // SAFETY: tests run one at a time under one lock.
    unsafe { std::env::set_var("REEL_FFMPEG", &bin); std::env::set_var("CHIP", chip); std::env::set_var("SLOTS", h.join("slot")) }
    let o = exporter::Options { fps: 30.0, ..options(&h.join("out"), chip) };
    exporter::export(exporter::begin(&id, &o).unwrap(), o);
    unsafe { std::env::remove_var("REEL_FFMPEG") }
    (exporter::last().unwrap(), frames, files::log_lines(200).split_off(had))
}
#[cfg(unix)]
#[test]
fn a_chip_that_dies_in_the_middle_is_followed_by_the_next_encoder() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let (s, frames, log) = export_with("dies");
    assert_eq!((s.stage.as_str(), s.error, s.frame), ("done", None, frames));
    assert!(s.checks.contains(&"Encoded by the processor, because no video chip answered".to_string()), "{:?}", s.checks);
    assert!(log.iter().any(|l| l.contains("The graphics card stopped encoding. the driver went away")), "{log:?}");
}
#[cfg(unix)]
#[test]
fn a_chip_that_shows_a_wrong_picture_is_never_used() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let (s, frames, log) = export_with("wrong");
    assert_eq!((s.stage.as_str(), s.error, s.frame), ("done", None, frames));
    assert!(s.checks.contains(&"Encoded by the processor, because no video chip answered".to_string()), "{:?}", s.checks);
    assert!(!log.iter().any(|l| l.contains("stopped encoding")), "it must be found out before the first frame: {log:?}");
}
#[cfg(unix)]
#[test]
fn a_chip_with_room_for_three_films_still_does_four_parts() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let workers = settings::settings().workers;
    settings::save_one("workers", 4.0).unwrap();
    let (s, frames, log) = export_with("few");
    settings::save_one("workers", workers).unwrap();
    assert_eq!((s.stage.as_str(), s.error, s.frame), ("done", None, frames));
    assert!(s.checks.contains(&"Encoded by the graphics card".to_string()), "{:?}", s.checks);
    assert_eq!(log.iter().filter(|l| l.contains("stopped encoding. no room for a fourth film")).count(), 1, "{log:?}");
}
#[cfg(unix)]
#[test]
fn a_full_disk_is_not_blamed_on_the_chip() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let room = settings::user_dir("room.txt");
    std::fs::create_dir_all(settings::user_dir("")).unwrap();
    std::fs::write(&room, "1000").unwrap();
    let (s, _, log) = export_with("dies");
    std::fs::remove_file(&room).unwrap();
    assert_eq!((s.stage.as_str(), s.error.as_deref()), ("failed", Some("the driver went away")), "it must not draw the film again and again");
    assert!(!log.iter().any(|l| l.contains("stopped encoding")), "{log:?}");
}
