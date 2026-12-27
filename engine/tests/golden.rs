//! The first engine's answers, recorded before the port (`main`, version 0.1.0). This one has to give the same.
//! The recorded prompts were changed by hand: every film needs a hook since 24 December 2026,
//! and names the shape of its story and the words for its post. Captions of two looks moved up the same day, out of the part
//! that phone apps cover.
use indexmap::IndexMap;
use serde_json::{Value, json};
use std::path::Path;
use std::sync::LazyLock;
use studio::{agent, film, js, lint, looks, mix, model::*, ops, prompts, shape::Shape, timing, words};

static G: LazyLock<Value> = LazyLock::new(|| serde_json::from_str(include_str!("golden.json")).unwrap());
fn all(k: &str) -> &'static Vec<Value> { G[k].as_array().unwrap() }
fn f(v: &Value) -> f64 { v.as_f64().unwrap() }
fn s(v: &Value) -> &str { v.as_str().unwrap() }
fn root() -> &'static Path { Path::new(env!("CARGO_MANIFEST_DIR")).parent().unwrap() }
fn load(film: &str) -> (Project, IndexMap<String, String>) {
    let dir = root().join("examples").join(film);
    let p = Project::read(&serde_json::from_str(&std::fs::read_to_string(dir.join("project.json")).unwrap()).unwrap()).unwrap();
    let src = p.scenes.iter().map(|s| (s.id.clone(), std::fs::read_to_string(dir.join(format!("history/scenes/{}/r{}.html", s.id, s.rev))).unwrap())).collect();
    (p, src)
}
#[track_caller]
fn same(a: &str, b: &str, what: &str) {
    if a == b { return }
    let i = a.char_indices().zip(b.chars()).find(|((_, x), y)| x != y).map_or(a.len().min(b.len()), |((i, _), _)| i);
    let cut = |t: &str| t.get(floor(t, i.saturating_sub(90))..floor(t, i + 160)).unwrap_or("").to_string();
    panic!("{what} differs at {i}\n  here:  {}\n  first: {}", cut(a), cut(b));
}
fn floor(t: &str, mut i: usize) -> usize { i = i.min(t.len()); while !t.is_char_boundary(i) { i -= 1 } i }

#[test]
fn numbers() {
    for g in all("fixed") {
        let v = f(&g["v"]);
        for (d, want) in g["out"].as_array().unwrap().iter().enumerate() { assert_eq!(js::fixed(v, d), s(want), "{v} to {d}") }
        assert_eq!(js::num(v), s(&g["js"]));
    }
    for g in all("fit") { let l: Vec<f64> = g["in"][0].as_array().unwrap().iter().map(f).collect(); assert_eq!(js::json(&timing::fit_durations(&l, f(&g["in"][1]), f(&g["in"][2]))), js::json(&g["out"])) }
    for g in all("time") {
        let t = f(&g["t"]);
        assert_eq!(js::json(&[24.0, 25.0, 30.0, 60.0].map(|r| timing::snap(t, r))), js::json(&g["snap"]));
        assert_eq!(timing::clock(t), s(&g["clock"]));
        assert_eq!(js::json(&(0..12).map(|i| timing::thumb_time(t.max(0.5), 30.0, i)).collect::<Vec<_>>()), js::json(&g["thumbs"]));
    }
    for g in all("size") { let i = &g["in"]; let (w, h) = mix::out_size(f(&i[0]), f(&i[1]), f(&i[2]), s(&i[3])); assert_eq!((w, h), (f(&g["out"]["width"]), f(&g["out"]["height"])), "{i}") }
    for g in all("words") { assert_eq!(words::plain(s(&g["in"])), s(&g["out"])) }
    for g in all("captions") { let even = |v: String| serde_json::from_str::<Value>(&v).unwrap(); assert_eq!(even(js::json(&looks::caption_style(s(&g["in"][0]), f(&g["in"][1])))), even(js::json(&g["out"]))) }
}
#[test]
fn film_pages() {
    for g in all("pages") {
        let (p, src) = load(s(&g["film"]));
        same(&film::page(&p, &src, f(&g["quality"])), s(&g["page"]), s(&g["film"]));
        for (a, b) in film::mix_list(&p).iter().zip(g["mix"].as_array().unwrap()) { let a = json!(a); for k in ["file", "kind", "start", "offset", "duration", "volume", "fadeIn", "fadeOut"] { assert!(js::same(&a[k], &b[k]), "{k}: {a} {b}") } }
        assert_eq!(film::mix_list(&p).len(), g["mix"].as_array().unwrap().len());
    }
    let (p, _) = load("the-strangest-marathon");
    assert_eq!(json!(mix::arguments(&film::mix_list(&p), Path::new("/films/x"), 30.0, Path::new("/tmp/o.wav"))), G["mix"][0]);
}
#[test]
fn edits() {
    for g in all("edits") {
        let (mut p, mut src) = load(s(&g["film"]));
        for step in g["steps"].as_array().unwrap() {
            let o = &step["op"];
            match ops::Op::read(o) {
                Err(studio::fail::Fail::Shape(i)) => assert_eq!(Some(i[0].message.as_str()), step["no"].as_str(), "{o}"),
                Err(e) => panic!("{o}: {e}"),
                Ok(op) => {
                    assert!(step["no"].is_null(), "{o} should be refused: {}", step["no"]);
                    match ops::apply(&p, &op).unwrap().checked() {
                        Err(e) => assert!(step["broke"].is_string(), "{o}: {e}"),
                        Ok(next) => { p = next; same(&js::json(&p), s(&step["after"]), &o.to_string()) }
                    }
                }
            }
        }
        let second = p.scenes.iter().map(|x| x.id.clone()).find(|x| x == "scene-002").unwrap();
        src.insert("scene-050".into(), src[&second].replace(&second, "scene-050"));
        same(&film::page(&p, &src, 0.6), s(&g["page"]), "the page after every edit");
        assert_eq!(json!([ops::can_split(&p, "layer", "l1", 1.0), ops::can_split(&p, "audio", "zz", 1.0)]), g["can"]);
        assert_eq!(ops::next_scene_id(p.scenes.iter().map(|x| x.id.as_str())), s(&g["next"]));
        let got: Vec<Value> = [0.0, 3.2, 9.9, 500.0].iter().flat_map(|t| [true, false].map(|y| { let (id, start) = timing::anchor(&p, *t, y); json!({"sceneId": id, "start": start}) })).collect();
        assert_eq!(js::json(&got), js::json(&g["anchors"]));
    }
}
/// Edits that are newer than the first engine. The window's answers were written down by `scripts/record-edits.ts`.
#[test]
fn cuts_the_bin_chapters_and_notes() {
    for g in all("cuts") {
        let mut p = Project::read(&serde_json::from_str(s(&g["first"])).unwrap()).unwrap();
        same(&js::json(&p), s(&g["first"]), "the film before any edit");
        for step in g["steps"].as_array().unwrap() {
            let o = &step["op"];
            match ops::Op::read(o) {
                Err(e) => assert!(step["no"] == true, "{o}: {e}"),
                Ok(op) => { assert!(step["no"].is_null(), "{o} should be refused"); p = ops::apply(&p, &op).unwrap().checked().unwrap(); same(&js::json(&p), s(&step["after"]), &o.to_string()) }
            }
        }
    }
}
#[test]
fn files_from_outside() {
    let settings = studio::settings::patch_shape();
    let check = |shape: &Shape, g: &Value| match shape.check(Some(&g["in"])) {
        Ok(v) => { assert!(g["no"].is_null(), "{} should be refused: {}", g["in"], g["no"]); same(&js::json(&v), &js::json(&g["ok"]), &g["in"].to_string()) }
        Err(i) => assert_eq!(json!(i.iter().take(8).map(|x| x.to_string()).collect::<Vec<_>>()), g["no"], "{}", g["in"]),
    };
    for g in all("files") { check(match s(&g["kind"]) { "board" => &BOARD, "direction" => &DIRECTION, "scene" => &SCENE_FILE, _ => &QUESTION }, g) }
    for g in all("settings") { check(&settings, g) }
    for g in all("projects") { check(&PROJECT, g) }
    for (bad, ok) in [("/etc/passwd", false), ("../x", false), ("a/../../b", false), ("a/./b", false), ("a\\b", false), ("https://x.y/z", false), ("audio/music/my song (1).mp3", true)] { assert_eq!(studio::shape::rel_path(bad), ok, "{bad}") }
}
#[test]
fn words_for_claude() {
    for g in all("prompts") {
        let (p, _) = load(s(&g["film"]));
        let brief = ops::over(&p.brief, g["brief"].as_object().unwrap()).unwrap();
        let mut p = Project { brief, ..p };
        p.scenes[0].marks = [("hero".to_string(), Mark { name: Some("Hero".into()), locked: Some(true) })].into_iter().collect();
        p.scenes[0].overrides = [("hero".to_string(), json!({"x": 1}).as_object().unwrap().clone())].into_iter().collect();
        let el = p.scenes[1].elements.first().map_or("q".to_string(), |e| e.id.clone());
        let (a, b) = (&p.scenes[0], &p.scenes[1]);
        let l = |x: &[&str]| x.iter().map(|t| t.to_string()).collect::<Vec<_>>();
        let out = [
            prompts::story(&p, &[], ""), prompts::scenes(&p, &p.scenes, true), prompts::scenes(&p, &p.scenes[1..3.min(p.scenes.len())], false), prompts::review(&p, &[], &[]), prompts::review(&p, &[("scene-001".into(), l(&["a", "b"]))], &[("cuts-1.jpg".into(), vec![("scene-001".into(), "scene-002".into())])]), prompts::repair("scene-002", &["x".into(), "y".repeat(500)]),
            prompts::direct_scene(&p, a, "make it red", true, Some("hero"), &l(&["attachments/a.png"])), prompts::direct_scene(&p, b, "slower", false, Some(&el), &[]), prompts::direct_film(&p, "all of it", true, &[]), prompts::direct_film(&p, "all of it", false, &l(&["attachments/a.md", "attachments/b.png"])), prompts::answered("a", "b", "c"),
            prompts::redraw(&p, b, false), prompts::redraw(&p, &Scene { rev: 0, ..b.clone() }, true), prompts::add_scene(&p, b, p.scenes.first(), p.scenes.get(2), true), prompts::add_scene(&p, a, None, None, false),
        ];
        // GOLDEN_WRITE=1 takes the new words over, for a change that is meant. Read the difference before keeping it.
        if std::env::var_os("GOLDEN_WRITE").is_some() {
            let f = root().join("engine/tests/golden.json");
            let mut t = std::fs::read_to_string(&f).unwrap();
            for (x, y) in out.iter().zip(g["out"].as_array().unwrap()) { t = t.replace(&serde_json::to_string(y).unwrap(), &serde_json::to_string(x).unwrap()) }
            std::fs::write(f, t).unwrap();
            continue;
        }
        for (i, (x, y)) in out.iter().zip(g["out"].as_array().unwrap()).enumerate() { same(x, s(y), &format!("{} prompt {i}", g["film"])) }
    }
}
#[test]
fn what_claude_says_and_draws() {
    let mut r = agent::Reader::default();
    for g in all("stream") { let got = json!(r.line(s(&g["in"]))); let (a, b) = (got.as_array().unwrap(), g["out"].as_array().unwrap()); assert_eq!(a.len(), b.len(), "{}", g["in"]); for (x, y) in a.iter().zip(b) { for (k, v) in y.as_object().unwrap() { assert_eq!(&x[k], v, "{k} in {}", g["in"]) } } }
    for g in all("checks") { assert_eq!(json!(lint::problems("scene-001", s(&g["in"]))), g["out"], "{}", js::head(s(&g["in"]), 300)) }
}
#[test]
fn text_never_breaks_out_into_markup() {
    let (mut p, src) = load("the-3-am-cringe-replay");
    p.name = "</title><script>alert(1)</script>".into();
    p.captions[0].text = "</script><img src=x onerror=1>".into();
    let html = film::page(&p, &src, 1.0);
    assert!(!html.contains("<script>alert") && !html.contains("</script><img"));
    // A scene that is not drawn yet is left out, but keeps its place in time.
    p.scenes[1].rev = 0;
    let html = film::page(&p, &src, 1.0);
    let data: Value = serde_json::from_str(html.split("window.RM_DATA=").nth(1).unwrap().split("</script>").next().unwrap()).unwrap();
    assert_eq!(data["order"].as_array().unwrap().len(), p.scenes.len() - 1);
    assert_eq!(f(&data["order"][1]["start"]), timing::four(p.scenes[0].duration + p.scenes[1].duration));
    assert_eq!(film::split_scene("<b>1</b><script>a()</script><i></i>"), ("<b>1</b><i></i>".to_string(), "a()".to_string()));
}
