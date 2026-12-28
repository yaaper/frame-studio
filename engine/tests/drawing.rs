//! Real pages in the real page engine: checks, stills and whole exports. Needs a display; the test script gives it a hidden one.
use serde_json::Value;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use studio::model::{Audio, Scene, Word};
use studio::{checks, exporter, files, ops, run, settings, sound, store};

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
/// The scene itself says what is wrong, and that comes back as an error or a warning.
#[test]
fn maps_are_drawn_in_every_look_and_the_camera_moves_between_held_drawings() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let look = |name: &str, scene: &str| { let seen = checks::inspect(&p, &p.scenes[0], scene, &h.join(name)); (seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:")).collect::<Vec<_>>()) };
    let fine = (Vec::<String>::new(), Vec::<String>::new());
    for way in ["plain", "paper", "ink", "pencil", "chalk", "marker", "pen"] {
        let scene = r##"<style>.frame{background:#eee}</style><div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><g class="m" data-depth="1"></g><g class="w" data-depth="1"></g><g class="p"><path d="M0 -20L40 0L0 20Z"/></g></svg></div><script>RM.scene("scene-001",(s)=>{
            const m = s.atlas('.m', { show: ['Portland, Oregon', 'Seattle'], as: 'WAY', at: 0.1, dur: 1 }); const r = m.route('.w', ['Portland, Oregon', 'Seattle'], { times: [0.5, 2] }).carry('.p')
            const far = (t, place) => { const q = s.$('.p').transform.baseVal.consolidate().matrix; const [x, y] = m.at(place); if (Math.hypot(q.e - x, q.f - y) > 2) throw new Error('wrong: at ' + t + ' it is not in ' + place) }
            if (r.end !== 2 || m.km('Portland, Oregon', 'Seattle') !== 229) throw new Error('wrong: ' + r.end + ' ' + m.km('Portland, Oregon', 'Seattle'))
            s.onLate((t) => { if (t < 0.4) far(t, 'Portland, Oregon'); if (t > 2.1) far(t, 'Seattle') }) })</script>"##.replace("WAY", way);
        assert_eq!(look(way, &scene), fine, "{way}");
    }
    // Twelve drawings a second, and a camera that goes on in between. `cam` is where it stands, so it tells the real time.
    let held = r##"<style>.frame{background:#eee}</style><div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><g class="a" data-depth="1"><rect class="b" x="100" y="800" width="300" height="300"/></g></svg></div><script>RM.scene("scene-001",(s)=>{
        s.step(12); s.camera({ x: 90 }, { at: 0, dur: s.D, ease: 'none' }); const o = { x: 0 }; s.tl.fromTo(o, { x: 0 }, { x: s.D, duration: s.D, ease: 'none' }, 0); s.tl.fromTo('.b', { x: 0 }, { x: 400, duration: s.D, ease: 'none' }, 0)
        let between = 0
        s.onFrame((t) => { const now = (s.cam.x / 90) * s.D; if (now > t + 0.01) between++
            if (Math.abs(o.x - t) > 0.001 || Math.abs(t * 12 - Math.round(t * 12)) > 0.01) throw new Error('wrong: the drawing is not held at ' + t)
            if (now < t - 0.001 || now > t + 1 / 12 + 0.001) throw new Error('wrong: the camera is at ' + now + ' and the drawing at ' + t)
            if (t > s.D - 0.4 && !between) throw new Error('wrong: the camera is held as well') }) })</script>"##;
    assert_eq!(look("held", held), fine);
    let other = look("other", &held.replace("s.step(12);", "s.step(12); s.camera = (to, o) => s.tl.to(s.cam, { x: to.x, duration: o.dur / 2, ease: 'none' }, 0);"));
    assert_ne!(other, fine, "a scene that throws in the middle has to be heard");
}
/// A set with real light: everything shares one renderer, a hand lies where it should, and a change by hand reaches the thing.
#[test]
fn sets_with_real_light_are_drawn_and_can_be_changed_by_hand() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let mut p = store::project(&id).unwrap();
    let who = p.direction.as_ref().unwrap()["cast"].as_object().unwrap().keys().next().unwrap().clone();
    let scene = r##"<style>.frame{background:#eee}</style><div class="frame"><canvas class="wx set"></canvas><p class="t" data-el="tag" style="margin:0;font-size:40px">Box</p></div><script>RM.scene("scene-001",(s)=>{
        s.step(12); const m = s.model('.set', { light: 'day', camera: { look: [0, 0.8, 0], far: 9, turn: 20, up: 15, fov: 30 } }); m.ground({ color: '#8a8f7a' })
        const box = m.box({ name: 'crate', w: 0.8, h: 0.8, d: 0.8, x: 0.7, color: '#c23b22' }); const he = m.person('WHO', { x: -0.6, z: 0, turn: 60 }); const lamp = m.lamp({ x: 0, y: 2, z: 1, power: 2, shadow: true, aim: [0, 0, 0] })
        he.walk({ to: [-0.15, 0], at: 0.2 }).reach('R', [0.25, 0.95, 0.1], { at: 1.2, dur: 0.4 }); s.tl.to(box, { turn: 40, duration: 1 }, 0.5); s.tl.to(lamp, { power: 0, duration: 0.3 }, 2); m.pin('.t', box, { dx: 40, dy: -300, line: true }); m.camera({ far: 7 }, { at: 0, dur: s.D })
        let first = null; s.onLate((t) => {
            if (t > 1.7) { const a = he.hand('R'); if (Math.hypot(a[0] - 0.25, a[1] - 0.95, a[2] - 0.1) > 0.06) throw new Error('wrong: the hand is at ' + a) }
            const c = s.$('.set'); const g = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; if (t > 0.3 && !(g[3] === 255 && g[0] + g[1] + g[2] > 20)) throw new Error('wrong: the set is empty at ' + t)
            if (t === 0) { const now = Array.from(c.getContext('2d').getImageData(300, 900, 200, 200).data).join(); if (first && first !== now) throw new Error('wrong: the same moment looks different'); first = now }
            const e = s.$('[data-ov="crate"]'); if (!e || !s.$('[data-ov="WHO"]')) throw new Error('wrong: nothing to hold on to') }) })</script>"##.replace("WHO", &who);
    let look = |p: &studio::model::Project, name: &str| { let seen = checks::inspect(p, &p.scenes[0], &scene, &h.join(name)); (seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:") || w.contains("GL")).collect::<Vec<_>>()) };
    assert_eq!(look(&p, "set"), (Vec::<String>::new(), Vec::<String>::new()));
    let before = std::fs::read(h.join("set/05.jpg")).unwrap();
    p.scenes[0].overrides.insert("crate".into(), serde_json::from_value(serde_json::json!({"x": -300, "color": "#2244ff"})).unwrap());
    assert_eq!(look(&p, "moved"), (Vec::<String>::new(), Vec::<String>::new()));
    assert_ne!(before, std::fs::read(h.join("moved/05.jpg")).unwrap(), "the crate was moved and painted blue");
}
/// Real places on a globe and on raised coasts, and people made of clay, wood and matches.
#[test]
fn the_earth_is_true_and_people_can_be_made_of_anything() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let who = p.direction.as_ref().unwrap()["cast"].as_object().unwrap().keys().next().unwrap().clone();
    let scene = r##"<style>.frame{background:#eee}</style><div class="frame"><canvas class="wx set"></canvas></div><script>RM.scene("scene-001",(s)=>{
        s.step(12); const m = s.model('.set', { light: 'day', camera: { look: [0, 1, 0], far: 9, turn: 0, up: 15, fov: 40 } })
        const e = m.earth({ r: 1, y: 2.4 }); const [a, b] = [e.at([0, 0]), e.at([0, 90])]; const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
        if (Math.abs(d) > 0.001 || Math.abs(e.at([90, 0])[1] - 1) > 0.001) throw new Error('wrong: the globe is bent')
        e.turn = e.turnTo([0, 30], 0); const f = m.where(e, e.at([0, 30])); if (Math.abs(f[0]) > 0.001 || f[2] < 0.99) throw new Error('wrong: the place is not in front ' + f)
        const way = e.thread({ places: ['London', 'Cairo'], times: [0.2, 1] })
        const r = m.relief({ w: 3, d: 3, show: ['Dover, United Kingdom', 'Calais'], across: 120 }); const land = r.at([51.2, 1.05]); const sea = r.at([51.0, 1.55])
        if (!(r.height(land[0], land[2]) > 0.08 && r.height(sea[0], sea[2]) < 0)) throw new Error('wrong: land and sea ' + r.height(land[0], land[2]) + ' ' + r.height(sea[0], sea[2]))
        const l = ['clay', 'peg', 'match'].map((body, i) => m.person('WHO', { name: body, body, x: i - 1, z: 2 })); l[0].pose({ eyeX: 1, brow: 1 }, { at: 0.2 }); l[1].walk({ to: [0, 2.5], at: 0.3 }); l[2].ignite({ at: 0.6 }).reach('R', [0.9, 1.1, 2.4], { at: 0.2, dur: 0.3 })
        const snow = m.air({ n: 40, ball: 0.5, y: 1 })
        s.onLate((t) => { if (t > 1.2) { const q = way.at(); const c = e.at('Cairo'); if (Math.hypot(...q.map((v, i) => v - c[i])) > 0.05) throw new Error('wrong: the thread is not in Cairo') }
            if (t > 0.7) { const w = l[2].hand('R'); if (Math.hypot(w[0] - 0.9, w[1] - 1.1, w[2] - 2.4) > 0.08) throw new Error('wrong: the hand is at ' + w) }
            if (snow.some((q) => Math.hypot(q.n.x, q.n.y - 1, q.n.z) > 0.52)) throw new Error('wrong: snow outside the ball') }) })</script>"##.replace("WHO", &who);
    let seen = checks::inspect(&p, &p.scenes[0], &scene, &h.join("earth"));
    assert_eq!((seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:") || w.contains("GL")).collect::<Vec<_>>()), (Vec::<String>::new(), Vec::<String>::new()));
}
/// A tube grows along its way, something runs along it, and a skin lets one see what lies inside.
#[test]
fn tubes_fill_and_skins_can_be_looked_through() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let scene = r##"<style>.frame{background:#000}</style><div class="frame"><canvas class="wx set"></canvas></div><script>RM.scene("scene-001",(s)=>{
        const m = s.model('.set', { light: 'studio', blur: 0, camera: { look: [0, 1, 0], far: 10, turn: 0, up: 0, fov: 40 }, world: { back: ['#000000', '#000000'], glow: 0, corners: 0, edges: 0, grain: 0 } })
        const tube = m.tube({ points: [[-1, 0.4, 0], [1, 0.4, 0]], r: 0.15, bend: false, color: '#ff2010', upto: 0 }); s.tl.to(tube, { upto: 1, duration: 1, ease: 'none' }, 0.5)
        const run = m.tube({ points: [[-1, -0.4, 0], [1, -0.4, 0]], r: 0.15, bend: false, stuff: 'stream', beats: 2, color: '#40ff40', glow: 0.5 }); s.tl.to(run, { flow: 0.5, duration: 1, ease: 'none' }, 0.5)
        m.ball({ r: 0.7, y: 2, stuff: 'shell', color: '#60a0ff' }); m.ball({ r: 0.2, y: 2, color: '#ff2010', glow: 0.4 })
        const { egg, limb, sum, skin, body } = m; const make = () => skin('bean', sum([egg([0, 0, 0], [0.3, 0.3, 0.3]), limb([0, 0, 0], [0.5, 0, 0], 0.2, 0.1)], 0.1), [-0.4, -0.4, -0.4], [0.7, 0.4, 0.4], 0.04)
        const bean = make(); if (make() !== bean) throw new Error('one shape was made twice'); body(bean, { y: -1.2, color: '#ffffff' })
        const c = s.$('.set'); const at = (x, y) => { const [u, v] = m.project([x, y, 0.1]); const k = c.width / s.W; return Array.from(c.getContext('2d').getImageData(Math.round(u * k), Math.round(v * k), 1, 1).data) }
        let first = null
        s.onLate((t) => { const [near, far, heart] = [at(-0.8, 0.4), at(0.8, 0.4), at(0, 2)]
            if (t < 0.45 && near[0] > 40) throw new Error('wrong: the tube is there too early ' + near)
            if (t > 0.8 && t < 1.2 && !(near[0] > 90 && far[0] < 40)) throw new Error('wrong: half way at ' + t + ' ' + near + ' | ' + far)
            if (t > 1.6 && far[0] < 90) throw new Error('wrong: the tube does not arrive ' + far)
            if (at(0, -1.2)[0] < 90 || at(0.45, -1.2)[0] < 90 || at(-0.5, -1.2)[0] > 40) throw new Error('wrong: the soft body is not where it should be')
            if (!(heart[0] > heart[2] + 40)) throw new Error('wrong: the skin hides what is inside ' + heart)
            const light = [-0.75, -0.25, 0.25, 0.75].map((x) => at(x, -0.4)[1]).join(); if (t < 0.4) first = light; if (t > 1.6 && light === first) throw new Error('wrong: nothing runs along the tube') }) })</script>"##;
    let seen = checks::inspect(&p, &p.scenes[0], scene, &h.join("tubes"));
    assert_eq!((seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:") || w.contains("GL")).collect::<Vec<_>>()), (Vec::<String>::new(), Vec::<String>::new()));
}
/// Whatever was drawn before, a picture is worked out from its own time: marks on the page sit on the things of the set, a hand goes from one thing to the next.
#[test]
fn a_set_remembers_nothing_of_the_last_picture() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let who = p.direction.as_ref().unwrap()["cast"].as_object().unwrap().keys().next().unwrap().clone();
    let scene = r##"<style>.t{position:absolute;left:0;top:200px;font:100px 'Reel Serif'}</style><div class="frame"><canvas class="wx set"></canvas><div class="t" data-el="one">gypsy</div><div class="t" data-el="two">second</div></div><script>RM.scene("scene-001",(s)=>{
        const m = s.model('.set', { blur: 0, camera: { look: [0, 1, 0], far: 6, turn: -40, up: 10, fov: 36 } }); m.camera({ turn: 40 }, { at: 0, dur: 2, ease: 'none' })
        const st = { x: -0.5 }; s.tl.to(st, { x: 0.1, duration: 2, ease: 'none' }, 0)
        const g = m.group({ y: 1.1, z: 0.45 }); const a = m.ball({ in: g, r: 0.05 }); const b = m.ball({ r: 0.05, x: 0.1, y: 1.4, z: 0.45 })
        let inner = null; m.each(() => { g.x = st.x }); m.each(() => { inner = m.project(m.where(a)) })
        const he = m.person('WHO', { x: 0, z: 0 }); const hand = he.hold('R'); he.reach('R', a, { at: 0, dur: 0.2 }); he.reach('R', b, { at: 1, dur: 0.4 })
        let page = null; s.onFrame(() => { page = m.project(m.where(a)) })
        s.words('[data-el=one]', { at: 0, dur: 0.1, out: 'up', outAt: 0.6 }); s.words('[data-el=two]', { at: 1.3, dur: 0.1 })
        const off = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], (p[2] || 0) - (q[2] || 0))
        s.onLate((t) => { const real = m.project(m.where(a))
            if (off(real, page) > 0.5 || off(real, inner) > 0.5) throw new Error('wrong: the place of the last picture at ' + t)
            const [to_a, to_b] = [off(m.where(hand), m.where(a)), off(m.where(hand), m.where(b))]
            if (t > 0.3 && t < 0.95 && to_a > 0.12) throw new Error('wrong: the first thing is not reached at ' + t + ', ' + to_a)
            if (t > 1.5 && to_b > 0.12) throw new Error('wrong: the second thing is not reached, ' + to_b) }) })</script>"##.replace("WHO", &who);
    let seen = checks::inspect(&p, &p.scenes[0], &scene, &h.join("marks"));
    assert_eq!((seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:") || w.contains("GL") || w.contains("gypsy") || w.contains("second")).collect::<Vec<_>>()), (Vec::<String>::new(), Vec::<String>::new()));
}
/// A face from close up: it comes from the cast, shuts its eyes, opens its mouth, and a word it does not know is named.
#[test]
fn a_face_looks_blinks_and_speaks() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = bring("the-3-am-cringe-replay");
    let p = store::project(&id).unwrap();
    let who = p.direction.as_ref().unwrap()["cast"].as_object().unwrap().keys().next().unwrap().clone();
    let scene = |more: &str| r##"<style>.frame{background:#000}</style><div class="frame"><canvas class="wx set"></canvas></div><script>RM.scene("scene-001",(s)=>{
        const m = s.model('.set', { light: 'studio', blur: 0, camera: { look: [0, -0.3, 0], far: 17, turn: 0, up: 0, fov: 14 }, world: { back: ['#000000', '#000000'], fill: 1, glow: 0, corners: 0, edges: 0, grain: 0 } })
        const f = m.head('WHO', { cell: 0.035, mouths: [[0, 0], [0.8, 0]], hair: 'crop', eyeColor: '#0000ff', skin: '#e0a080', MORE })
        f.to({ lids: 0 }, { at: 0.8, dur: 0.1 }); f.to({ lids: 1 }, { at: 1.4, dur: 0.1 }); f.say([[1.5, 0.8]])
        const c = s.$('.set'); const at = (x, y) => { const [u, v] = m.project([x, y, 0.8]); const k = c.width / s.W; return Array.from(c.getContext('2d').getImageData(Math.round(u * k), Math.round(v * k), 1, 1).data) }
        s.onLate((t) => { const skin = at(0.3, -0.5); const eye = at(0.29, 0.0); const mouth = at(0, -0.8)
            if (skin[0] < 90) throw new Error('wrong: no face ' + skin)
            if (t > 1 && t < 1.35 && !(eye[0] > eye[2] + 15)) throw new Error('wrong: the eyes are not shut at ' + t + ' ' + eye)
            if (t > 1.7 && mouth[0] > skin[0] * 0.6) throw new Error('wrong: the mouth is not open ' + mouth) }) })</script>"##.replace("WHO", &who).replace("MORE", more);
    let seen = checks::inspect(&p, &p.scenes[0], &scene("grey: 0.5"), &h.join("face"));
    assert_eq!((seen.errors, seen.warnings.into_iter().filter(|w| w.contains("wrong:") || w.contains("GL")).collect::<Vec<_>>()), (Vec::<String>::new(), Vec::<String>::new()));
    let seen = checks::inspect(&p, &p.scenes[0], &scene("beard: 'goatee'"), &h.join("face2"));
    assert!(seen.errors.iter().any(|e| e.contains("goatee") && e.contains("walrus")), "{:?}", seen.errors);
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
    // The cover has the colours of the film. Pictures count them by another table than video.
    let cover = file.replace("a test.mp4", "a test cover.jpg");
    let seen = |f: &str, how: &str| run::run(run::ffmpeg(), &["-v", "error", "-i", f, "-frames:v", "1", "-vf", &format!("{how}scale=6:10:flags=area,format=rgb24"), "-f", "rawvideo", "-"]).out;
    let (a, b) = (seen(&file, "scale=in_color_matrix=bt709:in_range=tv,format=rgb24,"), seen(&cover, "scale=in_color_matrix=bt601:in_range=pc,format=rgb24,"));
    assert_eq!((a.len(), b.len()), (180, 180));
    let worst = a.iter().zip(&b).map(|(x, y)| (i32::from(*x) - i32::from(*y)).abs()).max().unwrap();
    // This film has little red in it. With the wrong table it is 4 away, with the right one 1.
    assert!(worst <= 2, "the cover is {worst} away from the film");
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

fn edit(id: &str, op: serde_json::Value) { store::edit(id, ops::Op::read(&op).unwrap(), false, None).unwrap() }
fn scene(id: &str, scene: &str) -> Scene { store::project(id).unwrap().scene(scene).unwrap().clone() }
/// A clip of this film that lies on one scene.
fn clip(id: &str, kind: &str, scene: Option<&str>, start: f64, duration: f64) -> Audio {
    Audio { id: id.into(), kind: kind.into(), name: id.into(), file: "audio/tone.wav".into(), scene_id: scene.map(String::from), start, offset: 0.0, duration, source: 4.0, volume: 1.0, fade_in: 0.0, fade_out: 0.0, muted: false, raw: None, speed: 1.0, level: false, clean: false, dip: 0.0, speech: vec![], said: vec![], loud: String::new() }
}
fn word(text: &str, at: f64) -> Word { Word { text: text.into(), at } }

/// Cut in two at an odd moment, a sound plays exactly as it did in one piece.
#[test]
fn a_sound_that_is_cut_goes_on_without_a_click() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = short_film();
    let tone: Vec<f32> = (0..4 * 48000).map(|i| (i as f32 / 48000.0 * 173.0 * std::f32::consts::TAU).sin() * 0.7).collect();
    studio::band::write_wav(&store::at(&id, "audio/tone.wav"), &studio::band::bytes(&(tone.clone(), tone))).unwrap();
    store::change(&id, store::How::default(), |p| p.audio = vec![clip("v", "narration", Some("scene-001"), 0.15, 3.0)]).unwrap();
    let play = |name: &str| {
        let p = store::project(&id).unwrap();
        let out = h.join(name);
        run::run(run::ffmpeg(), &studio::mix::arguments(&studio::film::mix_list(&p), &store::dir(&id), 4.0, &out));
        let raw = out.with_extension("raw");
        run::run(run::ffmpeg(), &["-v", "error", "-y", "-i", &files::text(&out), "-f", "f32le", "-ac", "1", &files::text(&raw)]);
        std::fs::read(raw).unwrap().chunks_exact(4).map(|b| f32::from_le_bytes([b[0], b[1], b[2], b[3]])).collect::<Vec<_>>()
    };
    let whole = play("whole.wav");
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.4333}));
    assert_eq!(store::project(&id).unwrap().audio.len(), 2);
    let cut = play("cut.wav");
    assert_eq!(whole.len(), cut.len());
    let worst = whole.iter().zip(&cut).map(|(a, b)| (a - b).abs()).fold(0.0, f32::max);
    assert!(whole.iter().any(|v| v.abs() > 0.5) && worst < 0.06, "a jump of {worst}");
}
/// A scene that is looked at on its own hears its own words, also after it was cut, and not those of its neighbours.
#[test]
fn a_scene_is_checked_with_its_own_words() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = short_film();
    let long = scene(&id, "scene-001").authored;
    store::change(&id, store::How::default(), |p| p.audio = vec![Audio { said: vec![word("moon", 0.5), word("door", 2.0)], ..clip("a", "narration", Some("scene-001"), 0.1, 3.0) }, Audio { said: vec![word("moon", 0.2), word("cat", 0.4)], ..clip("b", "narration", Some("scene-002"), 0.1, 1.0) }]).unwrap();
    let page = |s: &str| format!(r##"<div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><rect id="r" data-el="r" width="600" height="600" fill="#a33"/></svg></div><script>RM.scene("{s}",(s)=>{{ for (const w of ['moon','door','cat']) s.hit(w, s.said(w, {{ or: 0 }})); s.tl.to('#r', {{ x: 300, duration: s.D }}, 0) }})</script>"##);
    let heard = |s: &Scene| { let seen = checks::inspect(&store::project(&id).unwrap(), s, &page(&s.id), &h.join("words")); assert_eq!(seen.errors, Vec::<String>::new()); seen.hits.iter().map(|w| (w.text.clone(), w.at)).collect::<Vec<_>>() };
    let near = |l: Vec<(String, f64)>, want: [f64; 3]| for ((w, at), want) in l.iter().zip(want) { assert!((at - want).abs() < 0.03, "{w} at {at}, not {want}") };
    near(heard(&scene(&id, "scene-001")), [0.6, 2.1, 0.0]);
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.5}));
    let (first, second) = (scene(&id, "scene-001"), store::project(&id).unwrap().scenes[1].clone());
    assert_eq!((second.of.as_deref(), second.show.map(|x| x.to)), (Some("scene-001"), Some(long)));
    // The drawing still goes by the words it was drawn for, in both halves.
    for s in [&first, &second] { near(heard(&s.whole()), [0.6, 2.1, 0.0]) }
    // New words for the second half are found where they are said in the drawing.
    store::change(&id, store::How::default(), |p| { p.audio.retain(|a| a.scene_id.as_deref() != Some(&second.id)); p.audio.push(Audio { said: vec![word("cat", 0.4)], ..clip("c", "narration", Some(&second.id), 0.1, 1.0) }); for s in p.scenes.iter_mut().filter(|s| s.id == second.id) { s.heard.clear() } }).unwrap();
    near(heard(&scene(&id, &second.id).whole()), [0.0, 0.0, 2.0]);
}
/// Sounds are written for a film. After a cut they are found where the picture went, and what lies in the bin is not heard.
#[test]
fn sounds_find_their_moments_after_a_cut() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let id = short_film();
    store::change(&id, store::How::default(), |p| { p.audio.clear(); p.scenes[0].hits = vec![word("knock", 0.5), word("slam", 2.5)]; p.scenes[1].hits = vec![word("ring", 0.4)] }).unwrap();
    let script = r#"RM.sounds((f) => { const b = (n) => f.thump(120, 60, 0.05); f.put('Knock', f.hit('scene-001', 'knock'), b()); f.put('Slam', f.hit('scene-001', 'slam'), b()); f.put('Ring', f.hit('scene-002', 'ring'), b()); f.put('Turn', f.scene('scene-001').end, b()) })"#;
    sound::keep_script(&id, sound::Kind::Sounds, script).unwrap();
    let places = |m: sound::Made| { let p = store::project(&id).unwrap(); m.clips.iter().map(|c| (c.name.clone(), ((studio::timing::abs_start(&p, c.scene_id.as_deref(), c.start)) * 100.0).round() / 100.0)).collect::<Vec<_>>() };
    let play = |loose: bool| sound::perform(&store::project(&id).unwrap(), sound::Kind::Sounds, script, loose).unwrap();
    let before = places(play(false).unwrap());
    assert_eq!(before.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(), ["Knock", "Slam", "Ring", "Turn"]);
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.5}));
    assert_eq!(places(play(false).unwrap()), before, "a cut alone changes nothing that is heard");
    // The second half goes into the bin. Its sound is left out, and the end of the scene is where the picture ends now.
    let half = store::project(&id).unwrap().scenes[1].id.clone();
    edit(&id, serde_json::json!({"type": "scene.aside", "id": half}));
    let left = play(false).unwrap();
    assert_eq!(left.lost, ["Slam"]);
    assert_eq!(places(left).iter().map(|x| x.0.as_str()).collect::<Vec<_>>(), ["Knock", "Ring", "Turn"]);
    // A scene that was thrown away is a mistake for Claude to mend, and nothing to bother a person with.
    edit(&id, serde_json::json!({"type": "scene.delete", "id": "scene-002"}));
    assert!(play(false).unwrap_err()[0].contains("There is no scene called scene-002"));
    assert_eq!(play(true).unwrap().lost, ["Slam", "Ring"]);
    // Nothing is played for a film that has none of these sounds any more.
    assert!(sound::again(&store::project(&id).unwrap(), sound::Kind::Sounds, true).unwrap().is_none());
}
#[test]
fn going_back_to_an_earlier_drawing_brings_its_cut_back() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let id = short_film();
    let first = scene(&id, "scene-001");
    edit(&id, serde_json::json!({"type": "scene.trim", "id": "scene-001", "by": 1}));
    let cut = scene(&id, "scene-001");
    // Drawn again from nothing, it is as long as what was seen, and all of it is shown.
    let html = store::rev_source(&id, "scene-001", first.rev).unwrap();
    let meta = |d: f64| serde_json::json!({"id": "scene-001", "duration": d, "elements": first.elements}).to_string();
    studio::stage::take_in(&id, "scene-001", &html, &meta(cut.duration), "Again", true).unwrap().unwrap();
    let new = scene(&id, "scene-001");
    assert_eq!((new.rev, new.show, new.authored), (first.rev + 1, None, cut.duration));
    edit(&id, serde_json::json!({"type": "scene.rev", "id": "scene-001", "rev": first.rev}));
    let back = scene(&id, "scene-001");
    assert_eq!((back.show, back.authored, back.heard.len()), (cut.show, first.authored, cut.heard.len()));
    edit(&id, serde_json::json!({"type": "scene.rev", "id": "scene-001", "rev": new.rev}));
    assert_eq!(scene(&id, "scene-001").show, None);
    // A drawing of the same length that was only changed keeps the cut of now.
    edit(&id, serde_json::json!({"type": "scene.rev", "id": "scene-001", "rev": first.rev}));
    studio::stage::take_in(&id, "scene-001", &html, &meta(first.authored), "Changed", false).unwrap().unwrap();
    assert_eq!(scene(&id, "scene-001").show, cut.show);
}
#[test]
fn notes_stay_with_their_picture_when_a_cut_is_undone() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let id = short_film();
    let note = |n: &str, scene: &str, t: f64| edit(&id, serde_json::json!({"type": "wish.add", "wish": {"id": n, "at": 1, "sceneId": scene, "t": t, "text": "closer"}}));
    let where_is = |n: &str| { let w = store::project(&id).unwrap().wishes.into_iter().find(|w| w.id == n).unwrap(); (w.scene_id.unwrap(), w.t.unwrap()) };
    note("before", "scene-001", 2.0);
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.5}));
    let half = store::project(&id).unwrap().scenes[1].id.clone();
    assert_eq!(where_is("before"), (half.clone(), 0.5));
    note("after", &half, 1.0);
    store::step(&id, true).unwrap();
    assert_eq!([where_is("before"), where_is("after")], [("scene-001".into(), 2.0), ("scene-001".into(), 2.5)]);
    store::step(&id, false).unwrap();
    assert_eq!([where_is("before"), where_is("after")], [(half.clone(), 0.5), (half.clone(), 1.0)]);
    store::step(&id, true).unwrap();
    // The same with a front that was taken off.
    edit(&id, serde_json::json!({"type": "scene.trim", "id": "scene-001", "by": 1}));
    assert_eq!(where_is("before").1, 1.0);
    note("later", "scene-001", 0.5);
    store::step(&id, true).unwrap();
    assert_eq!([where_is("before").1, where_is("later").1], [2.0, 1.5]);
}
#[test]
fn a_scene_in_the_bin_gives_its_number_to_a_new_one_and_a_full_film_says_so() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    home();
    let id = short_film();
    let old = scene(&id, "scene-002");
    edit(&id, serde_json::json!({"type": "scene.aside", "id": "scene-002"}));
    store::free_name(&id, "scene-002").unwrap();
    let p = store::project(&id).unwrap();
    let new = p.bin[0].scene.id.clone();
    assert!(new != "scene-002" && p.bin[0].audio.iter().all(|a| a.scene_id.as_deref() == Some(&new)));
    assert!(store::rev_source(&id, &new, old.rev).unwrap().contains(&new));
    edit(&id, serde_json::json!({"type": "scene.back", "id": new}));
    assert_eq!(scene(&id, &new).duration, old.duration);
    store::change(&id, store::How::default(), |p| while p.scenes.len() < 60 { let n = p.scenes.len(); p.scenes.push(Scene { id: format!("scene-{:03}", 100 + n), ..p.scenes[0].clone() }) }).unwrap();
    for op in [serde_json::json!({"type": "scene.duplicate", "id": "scene-001"}), serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.5})] {
        assert!(store::edit(&id, ops::Op::read(&op).unwrap(), false, None).unwrap_err().to_string().contains("60 scenes at most"));
    }
}
/// Starts and lengths are rounded, each for itself. No frame may fall between two scenes, where nothing would be drawn.
#[test]
fn no_frame_at_a_cut_is_empty() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = short_film();
    let bright = |s: &str| format!(r##"<div class="frame"><svg class="wx" viewBox="0 0 1080 1920"><rect width="1080" height="1920" fill="#fff"/><circle id="c" data-el="c" cx="300" cy="900" r="90" fill="#456"/></svg></div><script>RM.scene("{s}",(s)=>{{ s.tl.to('#c', {{ x: 300, duration: s.D }}, 0) }})</script>"##);
    store::change(&id, store::How::default(), |p| { p.audio.clear(); p.captions.clear(); p.layers.clear(); for s in &mut p.scenes { s.transition.kind = "cut".into() } }).unwrap();
    for s in ["scene-001", "scene-002"] {
        let one = scene(&id, s);
        studio::stage::take_in(&id, s, &bright(s), &serde_json::json!({"id": s, "duration": one.authored, "elements": []}).to_string(), "Bright", true).unwrap().unwrap();
        edit(&id, serde_json::json!({"type": "scene.duplicate", "id": s}));
    }
    // With these lengths, a third of a second after a third of a second, the rounded numbers leave a hole at a cut.
    for s in store::project(&id).unwrap().scenes { edit(&id, serde_json::json!({"type": "scene.patch", "id": s.id, "patch": {"duration": 25.0 / 30.0}})) }
    let o = exporter::Options { height: 360.0, fps: 30.0, ..options(&h.join("out"), "bright") };
    exporter::export(exporter::begin(&id, &o).unwrap(), o);
    let s = exporter::last().unwrap();
    assert_eq!((s.stage.as_str(), s.error.clone(), s.frame), ("done", None, 100));
    let raw = h.join("bright.raw");
    run::run(run::ffmpeg(), &["-v", "error", "-y", "-i", &s.file.unwrap(), "-vf", "scale=8:8,format=gray", "-f", "rawvideo", &files::text(&raw)]);
    let dark: Vec<usize> = std::fs::read(raw).unwrap().chunks_exact(64).enumerate().filter(|(_, f)| f.iter().map(|b| u32::from(*b)).sum::<u32>() < 64 * 128).map(|(i, _)| i).collect();
    assert_eq!(dark, Vec::<usize>::new(), "empty frames");
}
/// Cutting is done to the film, not to the picture: every frame of the video stays what it was.
#[test]
fn a_cut_changes_no_frame_of_the_video() {
    let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
    let h = home();
    let id = short_film();
    let film = |name: &str| {
        let o = exporter::Options { height: 360.0, ..options(&h.join("cuts"), name) };
        exporter::export(exporter::begin(&id, &o).unwrap(), o);
        let s = exporter::last().unwrap();
        assert_eq!((s.stage.as_str(), s.error.clone()), ("done", None));
        let raw = h.join(format!("{name}.raw"));
        run::run(run::ffmpeg(), &["-v", "error", "-y", "-i", &s.file.unwrap(), "-vf", "scale=45:80,format=gray", "-f", "rawvideo", &files::text(&raw)]);
        std::fs::read(raw).unwrap()
    };
    // A caption that lies over a cut becomes two, each with the words of its half. That is for the eye to see, so it is left out here.
    store::change(&id, store::How::default(), |p| p.captions.clear()).unwrap();
    let whole = film("whole");
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-001", "at": 1.5}));
    edit(&id, serde_json::json!({"type": "scene.cut", "id": "scene-002", "at": studio::timing::scene_start(&store::project(&id).unwrap(), "scene-002") + 2.0}));
    assert_eq!(store::project(&id).unwrap().scenes.len(), 4);
    let cut = film("cut");
    assert_eq!(whole.len(), cut.len());
    let (a, b): (Vec<&[u8]>, Vec<&[u8]>) = (whole.chunks_exact(45 * 80).collect(), cut.chunks_exact(45 * 80).collect());
    let apart = |i: usize, j: usize| a[i].iter().zip(b[j]).map(|(x, y)| f64::from(x.abs_diff(*y))).sum::<f64>() / 3600.0;
    // The encoder begins anew at other places, so no two videos are the same to the last bit. But every frame is itself, and not its neighbour.
    for i in 0..a.len() {
        let own = apart(i, i);
        assert!(own < 1.5, "frame {i} differs by {own} of 255");
        for j in [i.wrapping_sub(1), i + 1] { if j < b.len() { assert!(own <= apart(i, j) + 0.4, "frame {i} looks like frame {j}") } }
    }
}
